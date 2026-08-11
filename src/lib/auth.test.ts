import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EffectivePermissionSet } from "@/lib/permissions/engine";

const repoMock = vi.hoisted(() => ({
  getEffectivePermissions:
    vi.fn<(userId: number) => Promise<EffectivePermissionSet>>(),
  countActiveUsersManagers:
    vi.fn<(excludeUserId?: number) => Promise<number>>(),
}));
vi.mock("@/lib/permissions/repository", () => repoMock);

const { assertCanGrant, assertNotLastUsersManager, AuthError } = await import(
  "./auth"
);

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
