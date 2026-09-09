import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Fase 1.2E (MT-4) — `Setting` passou a ser tenant-aware (`@@unique([tenantId,
 * key])`). Estes testes provam a propriedade que sustenta Google Agenda/DJEN
 * por tenant: a MESMA `key` (ex.: "google_refresh_token") nunca cruza entre
 * tenants — nem para leitura, nem para escrita.
 */

const settingMock = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findMany: vi.fn(),
  update: vi.fn(),
  create: vi.fn(),
  deleteMany: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { setting: settingMock } }));

const { getSetting, getSettings, setSetting, deleteSetting } = await import(
  "./settings"
);

describe("settings — isolamento por tenant", () => {
  beforeEach(() => vi.clearAllMocks());

  it("getSetting sempre filtra por tenantId, nunca só pela key", async () => {
    settingMock.findFirst.mockResolvedValue({ value: "abc" });
    await getSetting("google_refresh_token", "t1");
    expect(settingMock.findFirst).toHaveBeenCalledWith({
      where: { key: "google_refresh_token", tenantId: "t1" },
    });
  });

  it("getSettings filtra pela lista de keys E pelo tenantId", async () => {
    settingMock.findMany.mockResolvedValue([]);
    await getSettings(["a", "b"], "t1");
    expect(settingMock.findMany).toHaveBeenCalledWith({
      where: { key: { in: ["a", "b"] }, tenantId: "t1" },
    });
  });

  it("setSetting cria a linha com o tenantId quando não existe ainda para este tenant", async () => {
    settingMock.findFirst.mockResolvedValue(null);
    await setSetting("google_client_id", "id-do-tenant-1", "t1");
    expect(settingMock.findFirst).toHaveBeenCalledWith({
      where: { key: "google_client_id", tenantId: "t1" },
    });
    expect(settingMock.create).toHaveBeenCalledWith({
      data: {
        key: "google_client_id",
        value: "id-do-tenant-1",
        tenantId: "t1",
      },
    });
  });

  it("setSetting de um tenant NUNCA atualiza a linha de outro tenant com a mesma key", async () => {
    // Tenant 2 ainda não tem linha própria — mesmo existindo uma para o
    // tenant 1 com a mesma key, a busca (já filtrada por tenantId) não a
    // encontra, então cria uma linha NOVA e independente para o tenant 2.
    settingMock.findFirst.mockResolvedValue(null);
    await setSetting("google_refresh_token", "token-do-tenant-2", "t2");
    expect(settingMock.update).not.toHaveBeenCalled();
    expect(settingMock.create).toHaveBeenCalledWith({
      data: {
        key: "google_refresh_token",
        value: "token-do-tenant-2",
        tenantId: "t2",
      },
    });
  });

  it("deleteSetting só apaga a linha do tenant informado", async () => {
    await deleteSetting("djen_oab_numero", "t1");
    expect(settingMock.deleteMany).toHaveBeenCalledWith({
      where: { key: "djen_oab_numero", tenantId: "t1" },
    });
  });
});
