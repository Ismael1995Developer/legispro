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

const ATTENTION = 0.8;
const LIMIT = 0.95;

export type CapacityLevel = "normal" | "atencao" | "critico";

export interface Gauge {
  active: number;
  max: number;
  ratio: number;
}

export interface CapacityReport {
  online: number;
  configuredCeiling: number;
  validatedCeiling: number | null;
  occupancy: number;
  available: number;
  level: CapacityLevel;
  memory: { usedMb: number; limitMb: number; ratio: number };
  cpu: { ratio: number } | null;
  database: Gauge | null;
  pool: Gauge | null;
  redis: null;
  traffic: TrafficSnapshot | null;
  eventLoopMs: number;
  jobs: { pending: number; running: number; failed: number } | null;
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

function gauge(active: number, max: number): Gauge | null {
  if (!Number.isFinite(active) || !Number.isFinite(max) || max <= 0)
    return null;
  const safeActive = Math.max(0, active);
  return { active: safeActive, max, ratio: safeActive / max };
}

export function assessCapacity(input: {
  online: number;
  ceiling: number;
  validatedCeiling: number | null;
  rssBytes: number;
  memLimitMb: number;
  cpuRatio: number | null;
  eventLoopMs: number;
  database: { active: number; max: number } | null;
  pool: { active: number; limit: number } | null;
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
  const database = input.database
    ? gauge(input.database.active, input.database.max)
    : null;
  const pool = input.pool ? gauge(input.pool.active, input.pool.limit) : null;
  const cpu =
    input.cpuRatio != null && Number.isFinite(input.cpuRatio)
      ? { ratio: Math.max(0, input.cpuRatio) }
      : null;
  const traffic = input.traffic;
  const jobs = input.jobs;
  const level = worstLevel([
    levelFromRatio(memoryRatio),
    levelFromRatio(occupancy),
    levelFromLatency(
      eventLoopMs,
      traffic?.p95Ms ?? null,
      traffic?.p99Ms ?? null,
    ),
    ...(database ? [levelFromRatio(database.ratio)] : []),
    ...(pool ? [levelFromRatio(pool.ratio)] : []),
    ...(cpu ? [levelFromRatio(cpu.ratio)] : []),
    ...(traffic ? [levelFromErrorRatio(traffic.errorRatio)] : []),
    ...(jobs
      ? [
          jobs.failed >= 3
            ? ("critico" as const)
            : jobs.failed > 0
              ? ("atencao" as const)
              : ("normal" as const),
        ]
      : []),
  ]);
  return {
    online,
    configuredCeiling: ceiling,
    validatedCeiling: input.validatedCeiling,
    occupancy,
    available: Math.max(0, 1 - occupancy),
    level,
    memory: { usedMb: Math.round(usedMb), limitMb, ratio: memoryRatio },
    cpu,
    database,
    pool,
    redis: null,
    traffic,
    eventLoopMs: Math.round(eventLoopMs),
    jobs,
    checkedAt: (input.now ?? new Date()).toISOString(),
  };
}

async function databaseGauges(): Promise<{
  database: { active: number; max: number } | null;
  poolActive: number | null;
}> {
  try {
    const rows = await prisma.$queryRaw<
      Array<{ active: unknown; max: unknown; pool: unknown }>
    >`
      SELECT count(*)::int AS active,
             current_setting('max_connections')::int AS max,
             count(*) FILTER (WHERE application_name = 'legispro')::int AS pool
      FROM pg_stat_activity
      WHERE datname = current_database()
    `;
    const row = rows[0];
    if (!row) return { database: null, poolActive: null };
    const active = Number(row.active);
    const max = Number(row.max);
    const pool = Number(row.pool);
    return {
      database:
        Number.isFinite(active) && Number.isFinite(max)
          ? { active, max }
          : null,
      poolActive: Number.isFinite(pool) ? pool : null,
    };
  } catch {
    return { database: null, poolActive: null };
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
  const [gauges, jobs, history] = await Promise.all([
    databaseGauges(),
    jobCounts(),
    readCapacityHistory(now),
  ]);
  const poolLimit = positiveInt(env.LEGISPRO_DB_CONNECTION_LIMIT, 10);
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
    database: gauges.database,
    pool:
      gauges.poolActive == null
        ? null
        : { active: gauges.poolActive, limit: poolLimit },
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
