import { describe, expect, it, vi } from "vitest";
import {
  assertActiveMembers,
  assertAllFound,
  CrossTenantReferenceError,
  UserNotInTenantError,
} from "./assert-in-tenant";

function dbWithMembers(userIds: number[]) {
  const findMany = vi
    .fn()
    .mockResolvedValue(userIds.map((userId) => ({ userId })));
  return { db: { tenantMembership: { findMany } } as never, findMany };
}

describe("assertActiveMembers (Feature-031.1)", () => {
  it("não consulta o banco quando não há usuário informado", async () => {
    const { db, findMany } = dbWithMembers([]);
    await assertActiveMembers(db, "t1", [null, undefined]);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("aceita quando todos têm vínculo ativo no escritório", async () => {
    const { db, findMany } = dbWithMembers([4, 5]);
    await assertActiveMembers(db, "t1", [4, 5, 4, null]);
    expect(findMany).toHaveBeenCalledWith({
      where: {
        userId: { in: [4, 5] },
        tenantId: "t1",
        active: true,
        user: { kind: "HUMAN" },
      },
      select: { userId: true },
    });
  });

  it("recusa (400) quando algum usuário é de outro escritório", async () => {
    const { db } = dbWithMembers([4]);
    await expect(assertActiveMembers(db, "t1", [4, 99])).rejects.toBeInstanceOf(
      UserNotInTenantError,
    );
    await expect(assertActiveMembers(db, "t1", [4, 99])).rejects.toMatchObject({
      status: 400,
    });
  });
});

describe("assertAllFound (Feature-031.1)", () => {
  it("aceita quando todos os ids pedidos vieram da consulta do escritório", () => {
    expect(() =>
      assertAllFound([1, 2, 2], [{ id: 1 }, { id: 2 }], "x"),
    ).not.toThrow();
  });

  it("recusa (404) quando falta algum id — de outro escritório ou inexistente", () => {
    expect(() =>
      assertAllFound([1, 2], [{ id: 1 }], "Parte não encontrada"),
    ).toThrow(CrossTenantReferenceError);
    try {
      assertAllFound([1, 2], [{ id: 1 }], "Parte não encontrada");
    } catch (e) {
      expect((e as { status: number }).status).toBe(404);
    }
  });
});
