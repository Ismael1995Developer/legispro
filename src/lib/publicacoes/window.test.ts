import { describe, expect, it } from "vitest";
import { computeWindow, lastSuccessfulRunWhere } from "./sync";

// 2026-11-10 09:00 em São Paulo (12:00Z).
const NOW = new Date("2026-11-10T12:00:00.000Z");

describe("computeWindow", () => {
  it("primeira execução: últimos 30 dias até hoje (fuso de São Paulo)", () => {
    expect(computeWindow(null, NOW)).toEqual({
      from: "2026-10-11",
      to: "2026-11-10",
    });
  });

  it("incremental: fim da última execução − 3 dias", () => {
    expect(computeWindow("2026-11-09", NOW)).toEqual({
      from: "2026-11-06",
      to: "2026-11-10",
    });
  });

  it("parada longa: teto de 90 dias", () => {
    expect(computeWindow("2026-01-01", NOW).from).toBe("2026-08-12");
  });

  it("perto da meia-noite UTC usa a data de São Paulo", () => {
    // 2026-11-11 01:00Z = 2026-11-10 22:00 em São Paulo.
    expect(computeWindow(null, new Date("2026-11-11T01:00:00.000Z")).to).toBe(
      "2026-11-10",
    );
  });
});

describe("lastSuccessfulRunWhere (Feature-031.7)", () => {
  it("só execução OK serve de base da janela: PARTIAL não avança (perderia o que ficou sem ler)", () => {
    const where = lastSuccessfulRunWhere("t1");
    expect(where).toMatchObject({ tenantId: "t1", status: "OK" });
    // `in: ["OK", "PARTIAL"]` era o defeito.
    expect(JSON.stringify(where)).not.toContain("PARTIAL");
  });

  it("depois de uma execução PARTIAL, a janela seguinte recomeça da última OK (cobre o que faltou)", () => {
    // Última OK terminou em 2026-11-01; a PARTIAL de 2026-11-09 NÃO conta.
    expect(computeWindow("2026-11-01", NOW)).toEqual({
      from: "2026-10-29",
      to: "2026-11-10",
    });
  });
});
