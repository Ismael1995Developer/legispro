import { describe, expect, it } from "vitest";
import { nextStageForFulfillment } from "./next-stage";

const s = (id: number, key: string, sortOrder: number, active = true) => ({
  id,
  key,
  sortOrder,
  active,
});

// Fluxo Geral, fora de ordem de propósito: a regra ordena por sortOrder.
const stages = [
  s(9, "CONCLUIDA", 90),
  s(1, "NOVA", 10),
  s(10, "CANCELADA", 100),
  s(2, "ANALISE", 20),
  s(3, "DOCUMENTOS_PENDENTES", 30, false),
  s(4, "EM_ANDAMENTO", 40),
];

describe("nextStageForFulfillment", () => {
  it("avança para a próxima etapa do fluxo", () => {
    expect(nextStageForFulfillment(stages, 1)?.key).toBe("ANALISE");
  });

  it("pula etapa inativa", () => {
    expect(nextStageForFulfillment(stages, 2)?.key).toBe("EM_ANDAMENTO");
  });

  it("da última etapa de trabalho vai para Concluída, nunca para Cancelada", () => {
    expect(nextStageForFulfillment(stages, 4)?.key).toBe("CONCLUIDA");
  });

  it("ação já encerrada não avança", () => {
    expect(nextStageForFulfillment(stages, 9)).toBeNull();
    expect(nextStageForFulfillment(stages, 10)).toBeNull();
  });

  it("etapa fora do fluxo: nada", () => {
    expect(nextStageForFulfillment(stages, 999)).toBeNull();
  });
});
