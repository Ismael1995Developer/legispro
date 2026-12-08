import { beforeEach, describe, expect, it, vi } from "vitest";

const department = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findUnique: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}));
const $transaction = vi.hoisted(() =>
  vi.fn(async (cb: (tx: unknown) => unknown) => cb({ department })),
);
vi.mock("@/lib/prisma", () => ({ prisma: { department, $transaction } }));

const recordAudit = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@/lib/audit", () => ({ recordAudit }));

import {
  createDepartment,
  deleteDepartment,
  updateDepartment,
} from "./repository";

describe("Departamentos — BUG-022 (mutação + audit atômicos)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("createDepartment: create e audit na mesma $transaction", async () => {
    department.findFirst.mockResolvedValueOnce(null); // sem conflito
    department.create.mockResolvedValueOnce({
      id: 1,
      name: "Financeiro",
      code: "FIN",
      manager: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      _count: { primaryMemberships: 0, memberships: 0 },
    });

    await createDepartment(
      { name: "Financeiro", code: "FIN", isActive: true },
      10,
      "t1",
    );

    expect($transaction).toHaveBeenCalledTimes(1);
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "DEPARTMENT_CREATED" }),
      { department },
    );
  });

  it("updateDepartment: update e audit na mesma $transaction", async () => {
    department.findFirst.mockResolvedValueOnce({
      id: 1,
      name: "Financeiro",
      isActive: true,
      managerId: null,
    }); // existing (posse confirmada no tenant)
    department.findFirst.mockResolvedValueOnce(null); // sem conflito de nome/código
    department.update.mockResolvedValueOnce({
      id: 1,
      name: "Financeiro 2",
      manager: null,
      isActive: true,
      managerId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      _count: { primaryMemberships: 0, memberships: 0 },
    });

    await updateDepartment(
      1,
      { name: "Financeiro 2", code: "FIN", isActive: true },
      10,
      "t1",
    );

    expect($transaction).toHaveBeenCalledTimes(1);
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "DEPARTMENT_CHANGED" }),
      { department },
    );
  });

  it("deleteDepartment: audita DEPOIS do delete, dentro da mesma transação (sem audit fantasma)", async () => {
    department.findFirst.mockResolvedValueOnce({
      id: 1,
      name: "Financeiro",
      code: "FIN",
      _count: { primaryMemberships: 0, memberships: 0 },
    });
    department.delete.mockResolvedValueOnce({});

    await deleteDepartment(1, 10, "t1");

    expect($transaction).toHaveBeenCalledTimes(1);
    expect(department.delete).toHaveBeenCalledWith({ where: { id: 1 } });
    const deleteOrder = department.delete.mock.invocationCallOrder[0];
    const auditOrder = recordAudit.mock.invocationCallOrder[0];
    expect(auditOrder).toBeGreaterThan(deleteOrder);
  });

  it("deleteDepartment: bloqueado se em uso — nem abre transação", async () => {
    department.findFirst.mockResolvedValueOnce({
      id: 1,
      name: "Financeiro",
      code: "FIN",
      _count: { primaryMemberships: 2, memberships: 0 },
    });

    await expect(deleteDepartment(1, 10, "t1")).rejects.toThrow(/vinculado/);
    expect($transaction).not.toHaveBeenCalled();
  });
});
