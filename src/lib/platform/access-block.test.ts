import { describe, expect, it, vi } from "vitest";
import {
  BLOCK_CODE,
  BLOCK_MESSAGE,
  accessBlockForUser,
  applyTenantAccess,
  blockOf,
  parseAccess,
} from "./access-block";

const memberships = (blocks: Array<string | null>) =>
  ({
    tenantMembership: {
      findMany: vi.fn(async () =>
        blocks.map((accessBlock) => ({ tenant: { accessBlock } })),
      ),
    },
  }) as never;

describe("acesso do escritório (048.6)", () => {
  it("só aceita os três valores da LeadForge", () => {
    expect(parseAccess("active")).toBe("active");
    expect(parseAccess("suspended_refund")).toBe("suspended_refund");
    expect(parseAccess("awaiting_payment")).toBe("awaiting_payment");
    expect(parseAccess("SUSPENDED")).toBeNull();
    expect(parseAccess(undefined)).toBeNull();
    expect(parseAccess({})).toBeNull();
  });

  it("ativo libera; os outros dois bloqueiam com o motivo certo", () => {
    expect(blockOf("active")).toBeNull();
    expect(blockOf("suspended_refund")).toBe("refund");
    expect(blockOf("awaiting_payment")).toBe("awaiting_payment");
    expect(BLOCK_MESSAGE.refund).toMatch(/dados estão preservados/);
    expect(BLOCK_MESSAGE.awaiting_payment).toMatch(/Conclua a contratação/);
    expect(BLOCK_CODE.refund).toBe("ACCOUNT_SUSPENDED_REFUND");
  });

  it("grava só a coluna do bloqueio, no escritório informado", async () => {
    const updateMany = vi.fn(async () => ({ count: 1 }));
    const prisma = { tenant: { updateMany } } as never;
    await applyTenantAccess(prisma, "t1", "suspended_refund");
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: "t1" },
      data: { accessBlock: "refund" },
    });
    await applyTenantAccess(prisma, "t1", "active");
    expect(updateMany).toHaveBeenLastCalledWith({
      where: { id: "t1" },
      data: { accessBlock: null },
    });
  });

  it("a pessoa só é barrada se TODOS os escritórios dela estão bloqueados", async () => {
    expect(await accessBlockForUser(memberships(["refund"]), 1)).toBe("refund");
    expect(await accessBlockForUser(memberships(["awaiting_payment"]), 1)).toBe(
      "awaiting_payment",
    );
    expect(
      await accessBlockForUser(memberships(["refund", null]), 1),
    ).toBeNull();
    expect(await accessBlockForUser(memberships([null]), 1)).toBeNull();
  });

  it("sem vínculo ou com falha de leitura, ninguém é trancado", async () => {
    expect(await accessBlockForUser(memberships([]), 1)).toBeNull();
    const broken = {
      tenantMembership: {
        findMany: vi.fn(async () => {
          throw new Error("db");
        }),
      },
    } as never;
    expect(await accessBlockForUser(broken, 1)).toBeNull();
  });
});
