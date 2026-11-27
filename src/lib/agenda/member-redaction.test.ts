/**
 * SEC-003 (Fase 2.1) — listagens não mostram responsável de outro escritório.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
const { hideForeignResponsibles } = await import("./member-redaction");

function fakeDb(members: number[]) {
  const findMany = vi.fn(
    async ({ where }: { where: { userId: { in: number[] } } }) =>
      where.userId.in
        .filter((id) => members.includes(id))
        .map((userId) => ({ userId })),
  );
  return { db: { tenantMembership: { findMany } } as never, findMany };
}

describe("hideForeignResponsibles — SEC-003 nas listagens", () => {
  it("apaga nome e id do responsável sem vínculo com o escritório", async () => {
    const { db, findMany } = fakeDb([10]);
    const items = [
      { id: 1, responsibleId: 10, responsibleName: "Colega" },
      {
        id: 2,
        responsibleId: 999,
        responsibleName: "Usuário de outro escritório",
      },
    ];

    const out = await hideForeignResponsibles("tenant-a", items, db);

    expect(out).toEqual([
      { id: 1, responsibleId: 10, responsibleName: "Colega" },
      { id: 2, responsibleId: null, responsibleName: null },
    ]);
    expect(findMany).toHaveBeenCalledWith({
      where: { tenantId: "tenant-a", active: true, userId: { in: [10, 999] } },
      select: { userId: true },
    });
  });

  it("itens sem responsibleId (agendamento, Google) passam intactos e sem consulta", async () => {
    const { db, findMany } = fakeDb([]);
    const items = [
      {
        id: 1,
        responsibleId: null,
        responsibleName: "Advogado do agendamento",
      },
      { id: 2, kind: "google" },
    ];

    expect(await hideForeignResponsibles("tenant-a", items, db)).toEqual(items);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("todos membros: devolve a mesma lista, com uma consulta só", async () => {
    const { db, findMany } = fakeDb([10, 11]);
    const items = [
      { responsibleId: 10, responsibleName: "A" },
      { responsibleId: 11, responsibleName: "B" },
      { responsibleId: 10, responsibleName: "A" },
    ];

    expect(await hideForeignResponsibles("tenant-a", items, db)).toBe(items);
    expect(findMany).toHaveBeenCalledTimes(1);
  });
});
