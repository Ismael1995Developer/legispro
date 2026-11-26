import { describe, expect, it } from "vitest";
import {
  assessCapacity,
  cpuRatioFromSamples,
  levelFromErrorRatio,
  levelFromLatency,
  levelFromRatio,
  parseCgroupMemory,
  parseCpuMax,
} from "./capacity";

const base = {
  online: 4,
  ceiling: 25,
  validatedCeiling: null,
  rssBytes: 100 * 1024 * 1024,
  memLimitMb: 512,
  cpuRatio: 0.2,
  eventLoopMs: 8,
  database: { active: 3, max: 100 },
  pool: { active: 2, limit: 10 },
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
      database: null,
      pool: null,
      cpuRatio: null,
    });
    expect(report.database).toBeNull();
    expect(report.pool).toBeNull();
    expect(report.cpu).toBeNull();
    expect(report.level).toBe("normal");
  });
});
