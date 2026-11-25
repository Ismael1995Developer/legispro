import { describe, expect, it } from "vitest";
import { buildMeuDia } from "./meu-dia";

const base = {
  prazosVencidos: 0,
  audienciasHoje: 0,
  lembretesVencidos: 0,
  recebimentoVencido: 0,
  protocolosPendentes: 0,
  prazosVencidosHref: "/prazos",
  audienciasHojeHref: "/audiencias",
  lembretesHref: "/lembretes",
  recebimentosHref: "/financeiro",
  protocolosHref: "/protocolos",
};

describe("meu dia", () => {
  it("omite o que está em zero e coloca o prazo vencido na frente", () => {
    const items = buildMeuDia({
      ...base,
      prazosVencidos: 2,
      protocolosPendentes: 1,
      audienciasHoje: 1,
    });
    expect(items.map((item) => item.id)).toEqual([
      "prazos",
      "audiencias",
      "protocolos",
    ]);
    expect(items[0]?.href).toBe("/prazos");
  });

  it("fica vazio quando não há pendência", () => {
    expect(buildMeuDia(base)).toEqual([]);
  });
});
