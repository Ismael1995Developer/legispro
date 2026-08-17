import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EffectivePermissionSet } from "@/lib/permissions/engine";

const repoMock = vi.hoisted(() => ({
  getEffectivePermissions:
    vi.fn<(userId: number) => Promise<EffectivePermissionSet>>(),
  countActiveUsersManagers:
    vi.fn<(excludeUserId?: number) => Promise<number>>(),
}));
vi.mock("@/lib/permissions/repository", () => repoMock);

const {
  assertCanGrant,
  assertCanGrantAll,
  assertNotLastUsersManager,
  AuthError,
} = await import("./auth");

describe("assertCanGrant — anti-escalada (Épico 50)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("ADMIN legado sempre pode conceder, sem sequer consultar o motor de permissões", async () => {
    await expect(
      assertCanGrant(1, "ADMIN", "users", "MANAGE"),
    ).resolves.toBeUndefined();
    expect(repoMock.getEffectivePermissions).not.toHaveBeenCalled();
  });

  it("permite conceder uma permissão que o próprio concedente possui", async () => {
    repoMock.getEffectivePermissions.mockResolvedValue(
      new Map([["clients:view", { scope: "ALL", isOverride: false }]]),
    );
    await expect(
      assertCanGrant(2, "AUTHOR", "clients", "VIEW"),
    ).resolves.toBeUndefined();
  });

  it("bloqueia conceder uma permissão que o concedente NÃO possui — núcleo do anti-escalada", async () => {
    repoMock.getEffectivePermissions.mockResolvedValue(new Map());
    await expect(
      assertCanGrant(2, "AUTHOR", "users", "MANAGE"),
    ).rejects.toThrow(AuthError);
  });

  it("não basta ter a MESMA ação em outro recurso — checagem é resource+action, não só action", async () => {
    repoMock.getEffectivePermissions.mockResolvedValue(
      new Map([["clients:manage", { scope: "ALL", isOverride: false }]]),
    );
    await expect(
      assertCanGrant(2, "AUTHOR", "users", "MANAGE"),
    ).rejects.toThrow(AuthError);
  });
});

describe("assertCanGrantAll — anti-escalada em lote (Épico 50, bug do 'selecionar todas')", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("ADMIN legado sempre pode, sem consultar o motor mesmo com muitos grants", async () => {
    const grants = Array.from({ length: 100 }, () => ({
      resource: "clients",
      action: "VIEW" as const,
    }));
    await expect(
      assertCanGrantAll(1, "ADMIN", grants),
    ).resolves.toBeUndefined();
    expect(repoMock.getEffectivePermissions).not.toHaveBeenCalled();
  });

  it("array vazio não consulta o banco", async () => {
    await expect(assertCanGrantAll(2, "AUTHOR", [])).resolves.toBeUndefined();
    expect(repoMock.getEffectivePermissions).not.toHaveBeenCalled();
  });

  it("busca o conjunto efetivo do concedente UMA ÚNICA VEZ, mesmo com dezenas de grants — não uma consulta por item", async () => {
    repoMock.getEffectivePermissions.mockResolvedValue(
      new Map([
        ["clients:view", { scope: "ALL", isOverride: false }],
        ["processes:view", { scope: "ALL", isOverride: false }],
      ]),
    );
    const grants = Array.from({ length: 50 }, () => ({
      resource: "clients",
      action: "VIEW" as const,
    }));
    await expect(
      assertCanGrantAll(2, "AUTHOR", grants),
    ).resolves.toBeUndefined();
    expect(repoMock.getEffectivePermissions).toHaveBeenCalledTimes(1);
  });

  it("bloqueia no primeiro grant que o concedente não possui, sem precisar checar o resto", async () => {
    repoMock.getEffectivePermissions.mockResolvedValue(
      new Map([["clients:view", { scope: "ALL", isOverride: false }]]),
    );
    await expect(
      assertCanGrantAll(2, "AUTHOR", [
        { resource: "clients", action: "VIEW" },
        { resource: "users", action: "MANAGE" },
      ]),
    ).rejects.toThrow(AuthError);
  });
});

describe("assertNotLastUsersManager — Épico 07/51", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("permite quando ainda sobra ao menos 1 gestor de usuários além do alvo", async () => {
    repoMock.countActiveUsersManagers.mockResolvedValue(1);
    await expect(assertNotLastUsersManager(5)).resolves.toBeUndefined();
    expect(repoMock.countActiveUsersManagers).toHaveBeenCalledWith(5);
  });

  it("bloqueia quando o usuário sendo removido/rebaixado é o último gestor", async () => {
    repoMock.countActiveUsersManagers.mockResolvedValue(0);
    await expect(assertNotLastUsersManager(5)).rejects.toThrow(AuthError);
  });
});
