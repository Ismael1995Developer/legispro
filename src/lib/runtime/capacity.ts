/**
 * Folga do processo do LegisPro. O teto configurado é a meta (100 pessoas).
 * O teto comprovado só existe depois de um teste de carga e vem da env
 * `LEGISPRO_VALIDATED_ONLINE`. Sem esse número, o cartão não trata a meta
 * como capacidade medida.
 *
 * CPU e memória vêm do cgroup deste processo. Não há socket do Docker.
 * Redis não está no processo: o campo fica nulo de propósito.
 */

import { readFileSync } from "node:fs";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { prisma } from "@/lib/prisma";
import {
  readCapacityHistory,
  rememberCapacity,
  type CapacityHistory,
} from "@/lib/runtime/capacity-history";
import { countOnline } from "@/lib/runtime/presence";
import { trafficSnapshot, type TrafficSnapshot } from "@/lib/runtime/traffic";

export const DEFAULT_MEM_LIMIT_MB = 2048;
export const DEFAULT_COMFORTABLE_ONLINE = 100;
/** Atraso do event loop que conta como atenção, e o que conta como crítico. */
export const EVENT_LOOP_ATTENTION_MS = 50;
export const EVENT_LOOP_CRITICAL_MS = 100;

/** Transação aberta e parada, e espera por lock de linha/tabela no PostgreSQL. */
export const IDLE_TX_ATTENTION_S = 60;
export const IDLE_TX_CRITICAL_S = 300;
export const LOCK_WAIT_ATTENTION_S = 5;
export const LOCK_WAIT_CRITICAL_S = 30;
/** `application_name` que `src/lib/prisma.ts` grava nas conexões do app. */
export const APP_DB_NAME = "legispro";

const ATTENTION = 0.8;
const LIMIT = 0.95;

export type CapacityLevel = "normal" | "atencao" | "critico";

export interface Gauge {
  active: number;
  max: number;
  ratio: number;
}

/**
 * Conexões vistas no `pg_stat_activity`, sem a própria conexão da coleta.
 * Conexão aberta não é conexão ocupada: o Prisma mantém o pool aberto ocioso.
 */
export interface ConnectionSnapshot {
  serverOpen: number;
  max: number;
  app: {
    open: number;
    active: number;
    idle: number;
    idleInTransaction: number;
    waitingLocks: number;
    longestIdleInTransactionSeconds: number | null;
    longestLockWaitSeconds: number | null;
    longestTransactionSeconds: number | null;
  };
}

export interface LevelReason {
  metric: string;
  level: Exclude<CapacityLevel, "normal">;
  detail: string;
}

export interface CapacityReport {
  contractVersion: 2;
  online: number;
  configuredCeiling: number;
  validatedCeiling: number | null;
  occupancy: number;
  available: number;
  level: CapacityLevel;
  levelReasons: LevelReason[];
  memory: { usedMb: number; limitMb: number; ratio: number };
  cpu: { ratio: number } | null;
  /** Contrato antigo: conexões abertas no servidor (não ocupadas). */
  database: Gauge | null;
  /** Contrato antigo: sem fonte da ocupação real do pool, sempre nulo. */
  pool: null;
  postgres: { open: number; max: number; ratio: number } | null;
  application: ConnectionSnapshot["app"] | null;
  prismaPool: {
    limit: number | null;
    occupancy: null;
    status: "indisponivel";
  };
  redis: null;
  traffic: TrafficSnapshot | null;
  trafficStatus: "ok" | "sem_amostras";
  eventLoopMs: number;
  jobs: { pending: number; running: number; failed: number } | null;
  collection: { database: "ok" | "falhou"; jobs: "ok" | "falhou" };
  history: CapacityHistory | null;
  checkedAt: string;
}

const loopDelay = monitorEventLoopDelay({ resolution: 20 });
loopDelay.enable();

function positiveInt(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

function optionalInt(raw: string | undefined): number | null {
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : null;
}

/** Bytes do cgroup, ou null quando o arquivo diz "max" ou não é um teto. */
export function parseCgroupMemory(raw: string): number | null {
  const text = raw.trim();
  if (!text || text === "max") return null;
  const bytes = Number(text);
  if (!Number.isFinite(bytes) || bytes <= 0 || bytes > 1e15) return null;
  return Math.round(bytes / (1024 * 1024));
}

/** `cpu.max` no formato "quota período". "max" significa sem teto. */
export function parseCpuMax(raw: string): number | null {
  const [quota, period] = raw.trim().split(/\s+/);
  if (!quota || !period || quota === "max") return null;
  const q = Number(quota);
  const p = Number(period);
  if (!Number.isFinite(q) || !Number.isFinite(p) || q <= 0 || p <= 0)
    return null;
  return q / p;
}

/** Fração dos núcleos usados entre duas leituras de `usage_usec`. */
export function cpuRatioFromSamples(
  prevUsec: number,
  prevAt: number,
  usec: number,
  at: number,
  cores: number,
): number | null {
  const elapsedMs = at - prevAt;
  const usedUsec = usec - prevUsec;
  if (elapsedMs < 500 || usedUsec < 0 || cores <= 0) return null;
  return usedUsec / (elapsedMs * 1000) / cores;
}

function cgroupText(file: string): string | null {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

function cgroupMemoryLimitMb(): number | null {
  for (const file of [
    "/sys/fs/cgroup/memory.max",
    "/sys/fs/cgroup/memory/memory.limit_in_bytes",
  ]) {
    const text = cgroupText(file);
    if (!text) continue;
    const parsed = parseCgroupMemory(text);
    if (parsed) return parsed;
  }
  return null;
}

/** Prefere o teto real do container. A env só vale fora do Docker. */
export function memoryLimitMb(
  env: Readonly<Record<string, string | undefined>> = process.env,
): number {
  return (
    cgroupMemoryLimitMb() ??
    positiveInt(env.LEGISPRO_APP_MEM_MB, DEFAULT_MEM_LIMIT_MB)
  );
}

export function comfortableOnline(
  env: Readonly<Record<string, string | undefined>> = process.env,
): number {
  return positiveInt(
    env.LEGISPRO_COMFORTABLE_ONLINE,
    DEFAULT_COMFORTABLE_ONLINE,
  );
}

export function levelFromRatio(ratio: number): CapacityLevel {
  if (!Number.isFinite(ratio) || ratio < 0) return "normal";
  if (ratio >= LIMIT) return "critico";
  if (ratio >= ATTENTION) return "atencao";
  return "normal";
}

/** Latência e event loop têm limite absoluto, não percentual de um teto. */
export function levelFromLatency(
  eventLoopMs: number,
  p95Ms: number | null,
  p99Ms: number | null,
): CapacityLevel {
  const levels: CapacityLevel[] = [
    eventLoopMs >= EVENT_LOOP_CRITICAL_MS
      ? "critico"
      : eventLoopMs >= EVENT_LOOP_ATTENTION_MS
        ? "atencao"
        : "normal",
  ];
  if (p95Ms != null) {
    levels.push(p95Ms >= 500 ? "critico" : p95Ms >= 400 ? "atencao" : "normal");
  }
  if (p99Ms != null) {
    levels.push(
      p99Ms >= 1500 ? "critico" : p99Ms >= 1000 ? "atencao" : "normal",
    );
  }
  return worstLevel(levels);
}

export function levelFromErrorRatio(ratio: number): CapacityLevel {
  if (!Number.isFinite(ratio) || ratio < 0.005) return "normal";
  if (ratio >= 0.01) return "critico";
  return "atencao";
}

export function worstLevel(levels: CapacityLevel[]): CapacityLevel {
  if (levels.includes("critico")) return "critico";
  if (levels.includes("atencao")) return "atencao";
  return "normal";
}

function levelFromSeconds(
  seconds: number | null,
  attention: number,
  critical: number,
): CapacityLevel {
  if (seconds == null || !Number.isFinite(seconds)) return "normal";
  if (seconds >= critical) return "critico";
  if (seconds >= attention) return "atencao";
  return "normal";
}

/** `connection_limit` do `DATABASE_URL` efetivo. Só o número sai daqui. */
export function poolLimitFromUrl(url: string | undefined): number | null {
  if (!url) return null;
  try {
    return optionalInt(
      new URL(url).searchParams.get("connection_limit") ?? undefined,
    );
  } catch {
    return null;
  }
}

export function assessCapacity(input: {
  online: number;
  ceiling: number;
  validatedCeiling: number | null;
  rssBytes: number;
  memLimitMb: number;
  cpuRatio: number | null;
  eventLoopMs: number;
  connections: ConnectionSnapshot | null;
  poolLimit: number | null;
  traffic: TrafficSnapshot | null;
  jobs: { pending: number; running: number; failed: number } | null;
  now?: Date;
}): Omit<CapacityReport, "history"> {
  const limitMb =
    input.memLimitMb > 0 ? input.memLimitMb : DEFAULT_MEM_LIMIT_MB;
  const usedMb = Math.max(0, input.rssBytes) / (1024 * 1024);
  const memoryRatio = usedMb / limitMb;
  const ceiling =
    input.ceiling > 0 ? input.ceiling : DEFAULT_COMFORTABLE_ONLINE;
  const online = Math.max(0, Math.floor(input.online));
  const occupancy = online / ceiling;
  const eventLoopMs = Number.isFinite(input.eventLoopMs)
    ? Math.max(0, input.eventLoopMs)
    : 0;
  const connections =
    input.connections &&
    Number.isFinite(input.connections.serverOpen) &&
    Number.isFinite(input.connections.max) &&
    input.connections.max > 0
      ? input.connections
      : null;
  const postgres = connections
    ? {
        open: Math.max(0, connections.serverOpen),
        max: connections.max,
        ratio: Math.max(0, connections.serverOpen) / connections.max,
      }
    : null;
  const app = connections?.app ?? null;
  const cpu =
    input.cpuRatio != null && Number.isFinite(input.cpuRatio)
      ? { ratio: Math.max(0, input.cpuRatio) }
      : null;
  const traffic = input.traffic;
  const jobs = input.jobs;

  // Ocupação do pool Prisma não tem fonte confiável: fica fora do nível.
  const checks: Array<[string, CapacityLevel, string]> = [
    [
      "memoria",
      levelFromRatio(memoryRatio),
      `${percentText(memoryRatio)} da memória do container`,
    ],
    [
      "online",
      levelFromRatio(occupancy),
      `${online} online para teto de ${ceiling}`,
    ],
    [
      "latencia",
      levelFromLatency(
        eventLoopMs,
        traffic?.p95Ms ?? null,
        traffic?.p99Ms ?? null,
      ),
      `event loop ${Math.round(eventLoopMs)} ms` +
        (traffic
          ? `, P95 ${Math.round(traffic.p95Ms)} ms, P99 ${Math.round(traffic.p99Ms)} ms`
          : ""),
    ],
  ];
  if (postgres) {
    checks.push([
      "postgres",
      levelFromRatio(postgres.ratio),
      `${postgres.open} de ${postgres.max} conexões do servidor abertas`,
    ]);
  }
  if (app) {
    checks.push([
      "transacao_ociosa",
      levelFromSeconds(
        app.longestIdleInTransactionSeconds,
        IDLE_TX_ATTENTION_S,
        IDLE_TX_CRITICAL_S,
      ),
      `transação aberta e parada há ${Math.round(app.longestIdleInTransactionSeconds ?? 0)} s`,
    ]);
    checks.push([
      "locks",
      levelFromSeconds(
        app.longestLockWaitSeconds,
        LOCK_WAIT_ATTENTION_S,
        LOCK_WAIT_CRITICAL_S,
      ),
      `${app.waitingLocks} consulta(s) esperando lock no PostgreSQL, a mais antiga há ${Math.round(app.longestLockWaitSeconds ?? 0)} s`,
    ]);
  }
  if (cpu) {
    checks.push([
      "cpu",
      levelFromRatio(cpu.ratio),
      `${percentText(cpu.ratio)} da CPU do container`,
    ]);
  }
  if (traffic) {
    checks.push([
      "erros",
      levelFromErrorRatio(traffic.errorRatio),
      `${percentText(traffic.errorRatio)} de erros no dashboard`,
    ]);
  }
  if (jobs) {
    checks.push([
      "jobs",
      jobs.failed >= 3 ? "critico" : jobs.failed > 0 ? "atencao" : "normal",
      `${jobs.failed} falha(s) de sincronização em 24 h`,
    ]);
  }
  const levelReasons: LevelReason[] = checks.flatMap(
    ([metric, level, detail]) =>
      level === "normal" ? [] : [{ metric, level, detail }],
  );

  return {
    contractVersion: 2,
    online,
    configuredCeiling: ceiling,
    validatedCeiling: input.validatedCeiling,
    occupancy,
    available: Math.max(0, 1 - occupancy),
    level: worstLevel(checks.map(([, level]) => level)),
    levelReasons,
    memory: { usedMb: Math.round(usedMb), limitMb, ratio: memoryRatio },
    cpu,
    database: postgres
      ? { active: postgres.open, max: postgres.max, ratio: postgres.ratio }
      : null,
    pool: null,
    postgres,
    application: app,
    prismaPool: {
      limit: input.poolLimit,
      occupancy: null,
      status: "indisponivel",
    },
    redis: null,
    traffic,
    trafficStatus: traffic ? "ok" : "sem_amostras",
    eventLoopMs: Math.round(eventLoopMs),
    jobs,
    collection: {
      database: connections ? "ok" : "falhou",
      jobs: jobs ? "ok" : "falhou",
    },
    checkedAt: (input.now ?? new Date()).toISOString(),
  };
}

function percentText(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}

function count(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function seconds(value: unknown): number | null {
  if (value == null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/** Uma leitura do `pg_stat_activity`; a conexão desta consulta fica de fora. */
export async function readConnections(): Promise<ConnectionSnapshot | null> {
  try {
    const rows = await prisma.$queryRaw<Array<Record<string, unknown>>>`
      WITH others AS (
        SELECT state, wait_event_type, state_change, query_start, xact_start,
               datname = current_database()
                 AND application_name = ${APP_DB_NAME} AS mine
        FROM pg_stat_activity
        WHERE backend_type = 'client backend'
          AND pid <> pg_backend_pid()
      )
      SELECT current_setting('max_connections')::int AS max,
             count(*)::int AS server_open,
             count(*) FILTER (WHERE mine)::int AS open,
             count(*) FILTER (WHERE mine AND state = 'active')::int AS active,
             count(*) FILTER (WHERE mine AND state = 'idle')::int AS idle,
             count(*) FILTER (
               WHERE mine AND state LIKE 'idle in transaction%'
             )::int AS idle_tx,
             count(*) FILTER (
               WHERE mine AND wait_event_type = 'Lock'
             )::int AS waiting_locks,
             max(EXTRACT(EPOCH FROM now() - state_change)) FILTER (
               WHERE mine AND state LIKE 'idle in transaction%'
             )::float8 AS longest_idle_tx_s,
             max(EXTRACT(EPOCH FROM now() - query_start)) FILTER (
               WHERE mine AND wait_event_type = 'Lock'
             )::float8 AS longest_lock_wait_s,
             max(EXTRACT(EPOCH FROM now() - xact_start)) FILTER (
               WHERE mine AND xact_start IS NOT NULL
             )::float8 AS longest_tx_s
      FROM others
    `;
    const row = rows[0];
    const max = Number(row?.max);
    if (!row || !Number.isFinite(max) || max <= 0) return null;
    return {
      serverOpen: count(row.server_open),
      max,
      app: {
        open: count(row.open),
        active: count(row.active),
        idle: count(row.idle),
        idleInTransaction: count(row.idle_tx),
        waitingLocks: count(row.waiting_locks),
        longestIdleInTransactionSeconds: seconds(row.longest_idle_tx_s),
        longestLockWaitSeconds: seconds(row.longest_lock_wait_s),
        longestTransactionSeconds: seconds(row.longest_tx_s),
      },
    };
  } catch {
    return null;
  }
}

async function jobCounts(): Promise<{
  pending: number;
  running: number;
  failed: number;
} | null> {
  try {
    const rows = await prisma.$queryRaw<
      Array<{ running: unknown; failed: unknown }>
    >`
      SELECT count(*) FILTER (WHERE status = 'RUNNING')::int AS running,
             count(*) FILTER (
               WHERE status = 'FAILED'
                 AND "startedAt" > now() - interval '24 hours'
             )::int AS failed
      FROM "IntegrationSyncRun"
    `;
    const row = rows[0];
    if (!row) return null;
    const running = Number(row.running);
    const failed = Number(row.failed);
    if (!Number.isFinite(running) || !Number.isFinite(failed)) return null;
    return { pending: 0, running, failed };
  } catch {
    return null;
  }
}

let previousCpu: { usec: number; at: number } | null = null;

function readCpuRatio(now: number): number | null {
  const stat = cgroupText("/sys/fs/cgroup/cpu.stat");
  const line = stat?.split("\n").find((item) => item.startsWith("usage_usec"));
  const usec = Number(line?.split(/\s+/)[1]);
  const coresText = cgroupText("/sys/fs/cgroup/cpu.max");
  const cores = coresText ? parseCpuMax(coresText) : null;
  if (!Number.isFinite(usec) || cores == null) return null;
  const prev = previousCpu;
  previousCpu = { usec, at: now };
  if (!prev) return null;
  return cpuRatioFromSamples(prev.usec, prev.at, usec, now, cores);
}

export async function readLiveCapacity(
  env: Readonly<Record<string, string | undefined>> = process.env,
  now: Date = new Date(),
): Promise<CapacityReport> {
  const [connections, jobs, history] = await Promise.all([
    readConnections(),
    jobCounts(),
    readCapacityHistory(now),
  ]);
  const report = assessCapacity({
    online: countOnline(now.getTime()),
    ceiling: comfortableOnline(env),
    validatedCeiling: optionalInt(env.LEGISPRO_VALIDATED_ONLINE),
    rssBytes: process.memoryUsage().rss,
    memLimitMb: memoryLimitMb(env),
    cpuRatio: readCpuRatio(now.getTime()),
    eventLoopMs: (() => {
      const meanMs = loopDelay.mean / 1e6;
      loopDelay.reset();
      return Number.isFinite(meanMs) ? meanMs : 0;
    })(),
    connections,
    poolLimit: poolLimitFromUrl(env.DATABASE_URL),
    traffic: trafficSnapshot(now.getTime()),
    jobs,
    now,
  });
  await rememberCapacity(
    {
      online: report.online,
      configuredCeiling: report.configuredCeiling,
      memoryRatio: report.memory.ratio,
      cpuRatio: report.cpu?.ratio ?? null,
      eventLoopMs: report.eventLoopMs,
    },
    now,
  );
  return { ...report, history };
}
