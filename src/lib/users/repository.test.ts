import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashPassword } from "@/lib/auth";

const user = vi.hoisted(() => ({
  findUnique: vi.fn(),
  update: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { user } }));
vi.mock("@/lib/audit", () => ({
  recordAudit: vi.fn().mockResolvedValue(undefined),
}));

import { changeOwnPassword, UserRepositoryError } from "./repository";

describe("changeOwnPassword — BUG-009 (troca obrigatória de senha)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("troca a senha, limpa mustChangePassword e revoga sessões antigas", async () => {
    const currentHash = await hashPassword("senha-temporaria-123");
    user.findUnique.mockResolvedValueOnce({ passwordHash: currentHash });
    user.update.mockResolvedValueOnce({});

    await changeOwnPassword(1, "senha-temporaria-123", "nova-senha-forte-456");

    expect(user.update).toHaveBeenCalledTimes(1);
    const [{ where, data }] = user.update.mock.calls[0];
    expect(where).toEqual({ id: 1 });
    expect(data.mustChangePassword).toBe(false);
    expect(data.sessionsInvalidatedAt).toBeInstanceOf(Date);
    expect(data.passwordHash).not.toBe(currentHash); // foi re-hasheada
  });

  it("rejeita quando a senha atual informada está errada — nunca troca", async () => {
    const currentHash = await hashPassword("senha-temporaria-123");
    user.findUnique.mockResolvedValueOnce({ passwordHash: currentHash });

    await expect(
      changeOwnPassword(1, "senha-errada", "nova-senha-forte-456"),
    ).rejects.toThrow(/[Ss]enha atual incorreta/);
    expect(user.update).not.toHaveBeenCalled();
  });

  it("rejeita nova senha curta (menos de 8 caracteres) — nunca troca", async () => {
    const currentHash = await hashPassword("senha-temporaria-123");
    user.findUnique.mockResolvedValueOnce({ passwordHash: currentHash });

    await expect(
      changeOwnPassword(1, "senha-temporaria-123", "curta"),
    ).rejects.toThrow(/8 caracteres/);
    expect(user.update).not.toHaveBeenCalled();
  });

  it("rejeita usuário inexistente", async () => {
    user.findUnique.mockResolvedValueOnce(null);

    await expect(
      changeOwnPassword(999, "qualquer", "nova-senha-forte-456"),
    ).rejects.toThrow(UserRepositoryError);
    expect(user.update).not.toHaveBeenCalled();
  });
});
