/**
 * SEC-022 (docs/reliability/SECURITY.md) — regressão: o responsável de um
 * acordo precisa ter vínculo ATIVO com o escritório. Antes, um id de usuário
 * de outro escritório era gravado e o nome dele aparecia na listagem.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  client: { findFirst: vi.fn() },
  process: { findFirst: vi.fn() },
  tenantMembership: { findMany: vi.fn() },
  agreement: { findFirst: vi.fn(), create: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/audit", () => ({
  recordAudit: vi.fn().mockResolvedValue(undefined),
}));

const { createAgreement, updateAgreement } = await import("./repository");
const { UserNotInTenantError } = await import("@/lib/tenant/assert-in-tenant");

const TENANT_A = "tenant-a";
const MEMBER_A = 10;
const OUTSIDER = 999;

describe("SEC-022 — responsável do acordo precisa ser do escritório", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.client.findFirst.mockResolvedValue({ id: 1 });
    db.tenantMembership.findMany.mockImplementation(
      async ({
        where,
      }: {
        where: { userId: { in: number[] }; tenantId: string };
      }) =>
        where.tenantId === TENANT_A
          ? where.userId.in
              .filter((id) => id === MEMBER_A)
              .map((userId) => ({ userId }))
          : [],
    );
  });

  it("createAgreement recusa responsável de outro escritório antes de gravar", async () => {
    await expect(
      createAgreement(
        {
          clientId: 1,
          responsibleId: OUTSIDER,
          installments: [],
        } as never,
        TENANT_A,
        MEMBER_A,
        { skipWarnings: true },
      ),
    ).rejects.toBeInstanceOf(UserNotInTenantError);
    expect(db.tenantMembership.findMany).toHaveBeenCalledWith({
      where: {
        userId: { in: [OUTSIDER] },
        tenantId: TENANT_A,
        active: true,
        user: { kind: "HUMAN" },
      },
      select: { userId: true },
    });
    expect(db.agreement.create).not.toHaveBeenCalled();
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("updateAgreement recusa trocar o responsável por alguém de outro escritório", async () => {
    db.agreement.findFirst.mockResolvedValue({
      id: 5,
      clientId: 1,
      processId: null,
      tenantId: TENANT_A,
    });

    await expect(
      updateAgreement(5, TENANT_A, { responsibleId: OUTSIDER } as never, 10),
    ).rejects.toMatchObject({ status: 400 });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("updateAgreement sem responsável informado não consulta membros", async () => {
    db.agreement.findFirst.mockResolvedValue({
      id: 5,
      clientId: 1,
      processId: null,
      tenantId: TENANT_A,
    });
    db.$transaction.mockRejectedValueOnce(new Error("parou na transação"));

    await expect(
      updateAgreement(5, TENANT_A, { notes: "x" } as never, 10),
    ).rejects.toThrow("parou na transação");
    expect(db.tenantMembership.findMany).not.toHaveBeenCalled();
  });
});
