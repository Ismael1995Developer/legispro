import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/audit", () => ({ recordAudit: vi.fn() }));
vi.mock("@/lib/reminders/repository", () => ({
  resolveRemindersByTarget: vi.fn(),
}));

import { createProcess, updateProcess } from "./process-repository";

/**
 * Feature-031.1 — dois escritórios: "t1" é o da sessão e "t2" é o de outro.
 * O banco simulado só devolve linhas do `tenantId` pedido, como o Postgres.
 */
const rows = {
  client: [
    { id: 1, tenantId: "t1" },
    { id: 2, tenantId: "t2" },
  ],
  adverseParty: [
    { id: 10, tenantId: "t1" },
    { id: 20, tenantId: "t2" },
  ],
  tag: [
    { id: 30, tenantId: "t1" },
    { id: 40, tenantId: "t2" },
  ],
  process: [{ id: 100, tenantId: "t1" }],
  member: [{ userId: 7, tenantId: "t1" }],
};

function fakeDb() {
  const create = vi.fn().mockResolvedValue({ id: 101 });
  const update = vi.fn().mockResolvedValue({ id: 100 });
  const db = {
    client: {
      findFirst: vi.fn(
        async ({ where }) =>
          rows.client.find(
            (r) => r.id === where.id && r.tenantId === where.tenantId,
          ) ?? null,
      ),
    },
    adverseParty: {
      findMany: vi.fn(async ({ where }) =>
        rows.adverseParty.filter(
          (r) => where.id.in.includes(r.id) && r.tenantId === where.tenantId,
        ),
      ),
    },
    tag: {
      findMany: vi.fn(async ({ where }) =>
        rows.tag.filter(
          (r) => where.id.in.includes(r.id) && r.tenantId === where.tenantId,
        ),
      ),
    },
    tenantMembership: {
      findMany: vi.fn(async ({ where }) =>
        rows.member.filter(
          (r) =>
            where.userId.in.includes(r.userId) && r.tenantId === where.tenantId,
        ),
      ),
    },
    process: {
      findFirst: vi.fn(
        async ({ where }) =>
          rows.process.find(
            (r) => r.id === where.id && r.tenantId === where.tenantId,
          ) ?? null,
      ),
      findUnique: vi.fn(),
      create,
      update,
    },
  };
  return { db: db as never, create, update };
}

const base = {
  clientId: 1,
  area: "trabalhista",
  status: "pre_protocolo",
  priority: "MEDIA",
} as never;

describe("createProcess — referências de outro escritório (Feature-031.1)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("recusa parte contrária de outro escritório e não grava", async () => {
    const { db, create } = fakeDb();
    await expect(
      createProcess(
        { ...(base as object), adversePartyIds: [10, 20] } as never,
        "t1",
        1,
        db,
      ),
    ).rejects.toMatchObject({ status: 404 });
    expect(create).not.toHaveBeenCalled();
  });

  it("recusa etiqueta de outro escritório e não grava", async () => {
    const { db, create } = fakeDb();
    await expect(
      createProcess(
        { ...(base as object), tagIds: [40] } as never,
        "t1",
        1,
        db,
      ),
    ).rejects.toMatchObject({ status: 404 });
    expect(create).not.toHaveBeenCalled();
  });

  it("recusa advogado responsável de outro escritório e não grava", async () => {
    const { db, create } = fakeDb();
    await expect(
      createProcess(
        { ...(base as object), responsibleLawyerId: 99 } as never,
        "t1",
        1,
        db,
      ),
    ).rejects.toMatchObject({ status: 400 });
    expect(create).not.toHaveBeenCalled();
  });

  it("grava quando tudo é do mesmo escritório", async () => {
    const { db, create } = fakeDb();
    await createProcess(
      {
        ...(base as object),
        adversePartyIds: [10],
        tagIds: [30],
        responsibleLawyerId: 7,
      } as never,
      "t1",
      1,
      db,
    ).catch(() => undefined); // o DTO simulado é mínimo; só importa que gravou
    expect(create).toHaveBeenCalledTimes(1);
  });
});

describe("updateProcess — referências de outro escritório (Feature-031.1)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("PATCH com partes contrárias de outro escritório não liga nem devolve CPF/CNPJ", async () => {
    const { db, update } = fakeDb();
    await expect(
      updateProcess(100, "t1", { adversePartyIds: [20] } as never, db),
    ).rejects.toMatchObject({ status: 404 });
    expect(update).not.toHaveBeenCalled();
  });

  it("PATCH com etiquetas de outro escritório é recusado", async () => {
    const { db, update } = fakeDb();
    await expect(
      updateProcess(100, "t1", { tagIds: [40] } as never, db),
    ).rejects.toMatchObject({ status: 404 });
    expect(update).not.toHaveBeenCalled();
  });

  it("PATCH trocando para cliente de outro escritório é recusado", async () => {
    const { db, update } = fakeDb();
    await expect(
      updateProcess(100, "t1", { clientId: 2 } as never, db),
    ).rejects.toMatchObject({ status: 404 });
    expect(update).not.toHaveBeenCalled();
  });

  it("PATCH com responsável de outro escritório é recusado", async () => {
    const { db, update } = fakeDb();
    await expect(
      updateProcess(100, "t1", { responsibleLawyerId: 99 } as never, db),
    ).rejects.toMatchObject({ status: 400 });
    expect(update).not.toHaveBeenCalled();
  });

  it("PATCH com ids do próprio escritório segue para o update", async () => {
    const { db, update } = fakeDb();
    await updateProcess(
      100,
      "t1",
      { adversePartyIds: [10], tagIds: [30], responsibleLawyerId: 7 } as never,
      db,
    ).catch(() => undefined);
    expect(update).toHaveBeenCalledTimes(1);
  });
});
