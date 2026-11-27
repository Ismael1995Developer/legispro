import { describe, expect, it } from "vitest";
import {
  assessCapacity,
  cpuRatioFromSamples,
  levelFromErrorRatio,
  levelFromLatency,
  levelFromRatio,
  parseCgroupMemory,
  parseCpuMax,
  poolLimitFromUrl,
  type ConnectionSnapshot,
} from "./capacity";

function connections(
  app: Partial<ConnectionSnapshot["app"]> = {},
  server: Partial<Omit<ConnectionSnapshot, "app">> = {},
): ConnectionSnapshot {
  return {
    serverOpen: 3,
    max: 100,
    ...server,
    app: {
      open: 2,
      active: 0,
      idle: 2,
      idleInTransaction: 0,
      waitingLocks: 0,
      longestIdleInTransactionSeconds: null,
      longestLockWaitSeconds: null,
      longestTransactionSeconds: null,
      ...app,
    },
  };
}

const base = {
  online: 4,
  ceiling: 25,
  validatedCeiling: null,
  rssBytes: 100 * 1024 * 1024,
  memLimitMb: 512,
  cpuRatio: 0.2,
  eventLoopMs: 8,
  connections: connections(),
  poolLimit: 10,
  traffic: null,
  jobs: null,
};

describe("nível da capacidade", () => {
  it("normal abaixo de 80%, atenção até 95% e crítico acima", () => {
    expect(levelFromRatio(0.79)).toBe("normal");
    expect(levelFromRatio(0.8)).toBe("atencao");
    expect(levelFromRatio(0.94)).toBe("atencao");
    expect(levelFromRatio(0.95)).toBe("critico");
  });

  it("latência e event loop usam milissegundos, não percentual", () => {
    expect(levelFromLatency(8, null, null)).toBe("normal");
    expect(levelFromLatency(50, null, null)).toBe("atencao");
    expect(levelFromLatency(100, null, null)).toBe("critico");
    expect(levelFromLatency(8, 400, 200)).toBe("atencao");
    expect(levelFromLatency(8, 500, 200)).toBe("critico");
    expect(levelFromLatency(8, 100, 1500)).toBe("critico");
  });

  it("erro a partir de 1% é crítico e meio por cento é atenção", () => {
    expect(levelFromErrorRatio(0.004)).toBe("normal");
    expect(levelFromErrorRatio(0.005)).toBe("atencao");
    expect(levelFromErrorRatio(0.01)).toBe("critico");
  });

  it("fica normal com pouca gente, memória e banco folgados", () => {
    expect(assessCapacity(base).level).toBe("normal");
  });

  it("atenção quando a memória passa de 80% do container", () => {
    const report = assessCapacity({
      ...base,
      rssBytes: 420 * 1024 * 1024,
    });
    expect(report.level).toBe("atencao");
    expect(report.memory.limitMb).toBe(512);
  });

  it("crítico quando o online chega a 95% do teto configurado", () => {
    const report = assessCapacity({ ...base, online: 24 });
    expect(report.level).toBe("critico");
    expect(report.validatedCeiling).toBeNull();
  });

  it("o teto comprovado não muda o nível sozinho", () => {
    const report = assessCapacity({ ...base, validatedCeiling: 40 });
    expect(report.level).toBe("normal");
    expect(report.validatedCeiling).toBe(40);
  });

  it("crítico quando o event loop chega a 100 ms", () => {
    expect(assessCapacity({ ...base, eventLoopMs: 100 }).level).toBe("critico");
  });

  it("crítico quando a taxa de erro do dashboard passa de 1%", () => {
    const report = assessCapacity({
      ...base,
      traffic: {
        rps: 2,
        errorRatio: 0.01,
        p95Ms: 80,
        p99Ms: 120,
        samples: 40,
      },
    });
    expect(report.level).toBe("critico");
  });

  it("uma falha de sincronização nas últimas 24 h é atenção", () => {
    expect(
      assessCapacity({
        ...base,
        jobs: { pending: 0, running: 0, failed: 1 },
      }).level,
    ).toBe("atencao");
  });

  it("lê o teto de memória do container e ignora max", () => {
    expect(parseCgroupMemory("536870912\n")).toBe(512);
    expect(parseCgroupMemory("max")).toBeNull();
  });

  it("lê o teto de CPU do cgroup", () => {
    expect(parseCpuMax("200000 100000")).toBe(2);
    expect(parseCpuMax("max 100000")).toBeNull();
  });

  it("calcula a fração de CPU entre duas leituras", () => {
    expect(cpuRatioFromSamples(0, 0, 250_000, 500, 1)).toBeCloseTo(0.5);
    expect(cpuRatioFromSamples(0, 0, 10, 100, 1)).toBeNull();
  });

  it("o padrão configurado cabe 100 pessoas em 2 GB e não está comprovado", () => {
    const report = assessCapacity({
      ...base,
      online: 40,
      ceiling: 0,
      memLimitMb: 0,
      rssBytes: 400 * 1024 * 1024,
    });
    expect(report.configuredCeiling).toBe(100);
    expect(report.validatedCeiling).toBeNull();
    expect(report.memory.limitMb).toBe(2048);
    expect(report.occupancy).toBeCloseTo(0.4);
    expect(report.level).toBe("normal");
    expect(report.redis).toBeNull();
  });

  it("segue sem o banco e não trata a falta de leitura como estouro", () => {
    const report = assessCapacity({
      ...base,
      connections: null,
      cpuRatio: null,
    });
    expect(report.database).toBeNull();
    expect(report.postgres).toBeNull();
    expect(report.application).toBeNull();
    expect(report.pool).toBeNull();
    expect(report.cpu).toBeNull();
    expect(report.level).toBe("normal");
  });
});

describe("conexões e pool (falso crítico do Pool Prisma 10/10)", () => {
  it("10 conexões abertas e ociosas, com limite 10, não geram alerta", () => {
    const report = assessCapacity({
      ...base,
      connections: connections({ open: 10, idle: 10 }, { serverOpen: 10 }),
      poolLimit: 10,
    });
    expect(report.level).toBe("normal");
    expect(report.levelReasons).toEqual([]);
    expect(report.application).toMatchObject({ open: 10, active: 0, idle: 10 });
    expect(report.postgres).toMatchObject({ open: 10, max: 100 });
  });

  it("a ocupação do pool fica indisponível e fora do nível, sem limite fictício", () => {
    const report = assessCapacity({ ...base, poolLimit: null });
    expect(report.prismaPool).toEqual({
      limit: null,
      occupancy: null,
      status: "indisponivel",
    });
    expect(report.pool).toBeNull();
    expect(report.level).toBe("normal");
  });

  it("o limite do pool vem do connection_limit do DATABASE_URL, só o número", () => {
    expect(
      poolLimitFromUrl(
        "postgresql://u:segredo@db:5432/x?schema=public&connection_limit=7",
      ),
    ).toBe(7);
    expect(poolLimitFromUrl("postgresql://u:segredo@db:5432/x")).toBeNull();
    expect(poolLimitFromUrl("não é url")).toBeNull();
    expect(poolLimitFromUrl(undefined)).toBeNull();
  });

  it("saturação real do PostgreSQL continua gerando alerta, com a causa", () => {
    const report = assessCapacity({
      ...base,
      connections: connections({}, { serverOpen: 96, max: 100 }),
    });
    expect(report.level).toBe("critico");
    expect(report.levelReasons).toEqual([
      expect.objectContaining({ metric: "postgres", level: "critico" }),
    ]);
    expect(
      assessCapacity({
        ...base,
        connections: connections({}, { serverOpen: 80, max: 100 }),
      }).level,
    ).toBe("atencao");
  });

  it("transação ociosa prolongada alerta; idle comum e idle in transaction curto não", () => {
    expect(
      assessCapacity({
        ...base,
        connections: connections({
          idleInTransaction: 1,
          longestIdleInTransactionSeconds: 3,
        }),
      }).level,
    ).toBe("normal");
    const attention = assessCapacity({
      ...base,
      connections: connections({
        idleInTransaction: 1,
        longestIdleInTransactionSeconds: 61,
      }),
    });
    expect(attention.level).toBe("atencao");
    expect(attention.levelReasons[0]?.metric).toBe("transacao_ociosa");
    expect(
      assessCapacity({
        ...base,
        connections: connections({
          idleInTransaction: 1,
          longestIdleInTransactionSeconds: 301,
        }),
      }).level,
    ).toBe("critico");
  });

  it("espera por lock no PostgreSQL é medida à parte da espera por conexão no pool", () => {
    const report = assessCapacity({
      ...base,
      connections: connections({ waitingLocks: 2, longestLockWaitSeconds: 31 }),
    });
    expect(report.level).toBe("critico");
    expect(report.levelReasons[0]).toMatchObject({ metric: "locks" });
    expect(report.prismaPool.occupancy).toBeNull();
    expect(
      assessCapacity({
        ...base,
        connections: connections({
          waitingLocks: 1,
          longestLockWaitSeconds: 1,
        }),
      }).level,
    ).toBe("normal");
  });

  it("sem amostras de tráfego: traffic nulo, 'sem_amostras' e nenhum alerta", () => {
    const report = assessCapacity({ ...base, traffic: null });
    expect(report.traffic).toBeNull();
    expect(report.trafficStatus).toBe("sem_amostras");
    expect(report.level).toBe("normal");
  });

  it("falha de coleta aparece como falha, não como utilização zero", () => {
    const report = assessCapacity({ ...base, connections: null, jobs: null });
    expect(report.collection).toEqual({ database: "falhou", jobs: "falhou" });
    expect(report.postgres).toBeNull();
    expect(report.application).toBeNull();
    const ok = assessCapacity({
      ...base,
      jobs: { pending: 0, running: 0, failed: 0 },
    });
    expect(ok.collection).toEqual({ database: "ok", jobs: "ok" });
  });

  it("o contrato novo mantém os campos antigos para o LeadForge atual", () => {
    const report = assessCapacity(base);
    expect(report.contractVersion).toBe(2);
    expect(report.database).toEqual({ active: 3, max: 100, ratio: 0.03 });
    expect(report.redis).toBeNull();
  });
});
