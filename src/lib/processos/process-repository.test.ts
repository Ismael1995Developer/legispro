import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

// A5.1A: o departamento do cadastro tem testes próprios (integração).
vi.mock("@/lib/organizacao/departamentos", () => ({
  departmentDataForCreate: async () => ({
    departmentId: 1,
    departmentSource: "MANUAL",
  }),
}));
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
    tenant: {
      findUnique: vi.fn(async () => ({ entitlements: null })),
    },
    process: {
      findFirst: vi.fn(
        async ({ where }) =>
          rows.process.find(
            (r) => r.id === where.id && r.tenantId === where.tenantId,
          ) ?? null,
      ),
      findUnique: vi.fn(),
      count: vi.fn(async () => 0),
      create,
      update,
    },
    // BUG-002: a trava da cota (`pg_advisory_xact_lock`) roda na transação.
    $executeRaw: vi.fn(async () => 0),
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

  it("recusa o processo quando a cota de ativos já está cheia", async () => {
    const { db, create } = fakeDb();
    const store = db as unknown as {
      tenant: { findUnique: ReturnType<typeof vi.fn> };
      process: { count: ReturnType<typeof vi.fn> };
    };
    store.tenant.findUnique.mockResolvedValueOnce({
      entitlements: {
        modules: ["processos"],
        limits: { activeProcesses: 1 },
      },
    });
    store.process.count.mockResolvedValueOnce(1);
    await expect(createProcess(base, "t1", 1, db)).rejects.toMatchObject({
      status: 403,
    });
    expect(create).not.toHaveBeenCalled();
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

describe("audiência — data e hora em São Paulo (Feature-031.3)", () => {
  // O servidor de produção roda em UTC; a máquina de quem desenvolve costuma
  // estar em São Paulo e esconderia o defeito. Força UTC só neste bloco.
  const tzOriginal = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = "UTC";
  });
  afterAll(() => {
    if (tzOriginal === undefined) delete process.env.TZ;
    else process.env.TZ = tzOriginal;
  });

  async function hearingDb() {
    const create = vi.fn().mockResolvedValue({
      id: 1,
      processId: 100,
      date: new Date(),
      responsible: null,
    });
    const { prisma } = await import("@/lib/prisma");
    Object.assign(prisma as object, {
      process: { findFirst: vi.fn().mockResolvedValue({ id: 100 }) },
      hearing: { create },
      tenantMembership: { findMany: vi.fn().mockResolvedValue([]) },
    });
    return create;
  }

  it("`datetime-local` sem fuso (14:30) é gravado como 14:30 de São Paulo, não 14:30 UTC", async () => {
    const create = await hearingDb();
    const { addHearing } = await import("./process-repository");

    await addHearing(100, "t1", {
      date: "2026-09-30T14:30",
      type: "instrucao",
      priority: "MEDIA",
    } as never).catch(() => undefined);

    const saved = create.mock.calls[0][0].data.date as Date;
    expect(saved.toISOString()).toBe("2026-09-30T17:30:00.000Z");
  });

  it("com fuso explícito mantém o próprio instante", async () => {
    const create = await hearingDb();
    const { addHearing } = await import("./process-repository");

    await addHearing(100, "t1", {
      date: "2026-09-30T14:30:00-03:00",
      type: "instrucao",
      priority: "MEDIA",
    } as never).catch(() => undefined);

    const saved = create.mock.calls[0][0].data.date as Date;
    expect(saved.toISOString()).toBe("2026-09-30T17:30:00.000Z");
  });

  it("texto que não é data e hora é recusado (400) e não grava", async () => {
    const create = await hearingDb();
    const { addHearing } = await import("./process-repository");

    await expect(
      addHearing(100, "t1", {
        date: "30/09/2026",
        type: "instrucao",
        priority: "MEDIA",
      } as never),
    ).rejects.toMatchObject({ status: 400 });
    expect(create).not.toHaveBeenCalled();
  });
});
