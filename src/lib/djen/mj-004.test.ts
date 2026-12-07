/**
 * MJ-004 (docs/monitoramento-juridico/SIJ-API-MATRIX.md): escritório sem OAB
 * não pode cair na OAB fixa do ambiente (`OFFICE_OAB`, legado single-tenant).
 * Com a variável definida, todo escritório sem OAB veria as intimações dela.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  tenant: { findUnique: vi.fn(async () => ({ entitlements: null })) },
  monitoredOab: {
    findMany: vi.fn(async () => [] as Array<Record<string, unknown>>),
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/integracoes/settings", () => ({
  getSettings: vi.fn(async () => ({})),
}));
// O antigo `src/lib/documentos/office.ts` (OFFICE_* do ambiente) foi
// removido: nem DJEN nem documentos leem OAB/identidade do ambiente.

import { fetchPublicacoes, getDjenOabs } from "./client";

afterEach(() => {
  vi.unstubAllGlobals();
  prismaMock.monitoredOab.findMany.mockReset().mockResolvedValue([]);
});

describe("MJ-004: sem OAB do escritório, nenhuma OAB é consultada", () => {
  it("getDjenOabs não usa a OAB do ambiente", async () => {
    const state = await getDjenOabs("t-sem-oab");
    expect(state.oabs).toEqual([]);
    expect(state.fonte).not.toBe("escritorio");
  });

  it("fetchPublicacoes não chama o DJEN", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchPublicacoes("t-sem-oab")).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("com OAB unificada, o DJEN consulta só as marcadas para o DJEN, na ordem de cadastro", async () => {
    prismaMock.monitoredOab.findMany.mockResolvedValue([
      { uf: "RS", number: "1", djenEnabled: true },
      { uf: "SC", number: "2", djenEnabled: false },
      { uf: "PR", number: "3", djenEnabled: true },
    ]);
    const state = await getDjenOabs("t1");
    expect(state).toMatchObject({
      fonte: "config",
      oabs: [
        { numero: "1", uf: "RS" },
        { numero: "3", uf: "PR" },
      ],
    });
  });
});
