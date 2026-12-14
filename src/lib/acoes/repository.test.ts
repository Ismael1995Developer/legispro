import { beforeEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ findFirst: vi.fn() }));
const processModel = vi.hoisted(() => ({ findFirst: vi.fn() }));
const legalActionStage = vi.hoisted(() => ({ findFirst: vi.fn() }));
const tenantMembership = vi.hoisted(() => ({ findFirst: vi.fn() }));
const generatedDocument = vi.hoisted(() => ({ findMany: vi.fn() }));
const legalAction = vi.hoisted(() => ({ findFirst: vi.fn() }));
const txLegalAction = vi.hoisted(() => ({
  create: vi.fn().mockResolvedValue({ id: 99 }),
  update: vi.fn(),
}));
const txStageHistory = vi.hoisted(() => ({
  create: vi.fn().mockResolvedValue({}),
}));
const txChecklist = vi.hoisted(() => ({
  deleteMany: vi.fn(),
  createMany: vi.fn(),
}));

const $transaction = vi.hoisted(() =>
  vi.fn(async (cb: (tx: unknown) => unknown) =>
    cb({
      legalAction: txLegalAction,
      legalActionStageHistory: txStageHistory,
      legalActionChecklistItem: txChecklist,
    }),
  ),
);

vi.mock("@/lib/prisma", () => ({
  prisma: {
    client,
    process: processModel,
    legalActionStage,
    tenantMembership,
    generatedDocument,
    legalAction,
    $transaction,
  },
}));
vi.mock("@/lib/audit", () => ({
  recordAudit: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/agenda/action-sync", () => ({
  mirrorLegalActionOnAgenda: vi.fn().mockResolvedValue(undefined),
}));

import {
  createLegalAction,
  updateLegalAction,
  getLegalAction,
  LegalActionError,
} from "./repository";
import type {
  LegalActionCreateInput,
  LegalActionUpdateInput,
} from "./validation";

const TENANT = "t1";

function baseCreateInput(
  overrides: Partial<LegalActionCreateInput> = {},
): LegalActionCreateInput {
  return {
    title: "Ação teste",
    actionType: "Cobrança",
    clientId: 1,
    processId: undefined,
    responsibleId: undefined,
    stageId: 10,
    priority: "normal",
    contractSignedAt: undefined,
    dueDate: undefined,
    description: undefined,
    notes: undefined,
    checklist: [],
    documentIds: [],
    ...overrides,
  };
}

function fullActionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 99,
    title: "Ação teste",
    actionType: "Cobrança",
    clientId: 1,
    client: { name: "Cliente", company: null },
    contractSignedAt: null,
    processId: null,
    process: null,
    responsibleId: null,
    responsible: null,
    priority: "normal",
    dueDate: null,
    description: null,
    notes: null,
    stage: {
      id: 10,
      key: "NOVA",
      name: "Nova",
      color: "gray",
      sortOrder: 0,
      active: true,
    },
    checklist: [],
    documents: [],
    stageHistory: [],
    createdAt: new Date("2026-01-01T12:00:00-03:00"),
    updatedAt: new Date("2026-01-01T12:00:00-03:00"),
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  client.findFirst.mockResolvedValue({ id: 1 });
  legalActionStage.findFirst.mockResolvedValue({ id: 10 });
  txLegalAction.create.mockResolvedValue({ id: 99 });
  txStageHistory.create.mockResolvedValue({});
});

describe("createLegalAction — Fase 1.2G (Achado 1): documentIds cross-tenant", () => {
  it("documentIds vazio: não consulta generatedDocument", async () => {
    legalAction.findFirst.mockResolvedValue(fullActionRow());
    await createLegalAction(baseCreateInput(), TENANT, 5);
    expect(generatedDocument.findMany).not.toHaveBeenCalled();
  });

  it("documentId pertence ao tenant → PASS, grava documents.connect", async () => {
    generatedDocument.findMany.mockResolvedValue([{ id: 7 }]);
    legalAction.findFirst.mockResolvedValue(
      fullActionRow({ documents: [{ id: 7, title: "Doc" }] }),
    );
    await createLegalAction(baseCreateInput({ documentIds: [7] }), TENANT, 5);
    expect(generatedDocument.findMany).toHaveBeenCalledWith({
      where: { id: { in: [7] }, client: { tenantId: TENANT } },
      select: { id: true },
    });
    expect(txLegalAction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          documents: { connect: [{ id: 7 }] },
        }),
      }),
    );
  });

  it("documentId de outro tenant (não encontrado na query filtrada) → BLOCK, nunca grava", async () => {
    generatedDocument.findMany.mockResolvedValue([]);
    await expect(
      createLegalAction(baseCreateInput({ documentIds: [999] }), TENANT, 5),
    ).rejects.toBeInstanceOf(LegalActionError);
    expect(txLegalAction.create).not.toHaveBeenCalled();
  });

  it("lista mista (1 válido + 1 de outro tenant) → BLOCK COMPLETO, nunca aceita parcialmente", async () => {
    generatedDocument.findMany.mockResolvedValue([{ id: 7 }]); // só 1 dos 2 pertence ao tenant
    await expect(
      createLegalAction(baseCreateInput({ documentIds: [7, 999] }), TENANT, 5),
    ).rejects.toBeInstanceOf(LegalActionError);
    expect(txLegalAction.create).not.toHaveBeenCalled();
  });

  it("documentIds duplicados: consulta só os ids únicos", async () => {
    generatedDocument.findMany.mockResolvedValue([{ id: 7 }]);
    legalAction.findFirst.mockResolvedValue(
      fullActionRow({ documents: [{ id: 7, title: "Doc" }] }),
    );
    await createLegalAction(
      baseCreateInput({ documentIds: [7, 7] }),
      TENANT,
      5,
    );
    expect(generatedDocument.findMany).toHaveBeenCalledWith({
      where: { id: { in: [7] }, client: { tenantId: TENANT } },
      select: { id: true },
    });
  });
});

describe("createLegalAction — Fase 1.2G (Achado 2): responsibleId cross-tenant", () => {
  it("responsibleId com membership ativa no tenant → PASS", async () => {
    tenantMembership.findFirst.mockResolvedValue({ id: "m1" });
    legalAction.findFirst.mockResolvedValue(
      fullActionRow({ responsibleId: 42, responsible: { name: "Fulano" } }),
    );
    await createLegalAction(baseCreateInput({ responsibleId: 42 }), TENANT, 5);
    expect(tenantMembership.findFirst).toHaveBeenCalledWith({
      where: {
        userId: 42,
        tenantId: TENANT,
        active: true,
        user: { kind: "HUMAN" },
      },
      select: { id: true },
    });
  });

  it("responsibleId sem membership ativa no tenant → BLOCK, nunca grava", async () => {
    tenantMembership.findFirst.mockResolvedValue(null);
    await expect(
      createLegalAction(baseCreateInput({ responsibleId: 42 }), TENANT, 5),
    ).rejects.toBeInstanceOf(LegalActionError);
    expect(txLegalAction.create).not.toHaveBeenCalled();
  });

  it("responsibleId ausente: não consulta tenantMembership", async () => {
    legalAction.findFirst.mockResolvedValue(fullActionRow());
    await createLegalAction(baseCreateInput(), TENANT, 5);
    expect(tenantMembership.findFirst).not.toHaveBeenCalled();
  });
});

describe("updateLegalAction — Fase 1.2G: mesma validação no update, de forma atômica", () => {
  beforeEach(() => {
    legalAction.findFirst.mockImplementation(
      async (args: { include?: unknown }) =>
        args.include
          ? fullActionRow()
          : { id: 99, clientId: 1, processId: null },
    );
  });

  it("documentIds de outro tenant → BLOCK antes de qualquer escrita (legalAction.update nunca chamado)", async () => {
    generatedDocument.findMany.mockResolvedValue([]);
    const input: LegalActionUpdateInput = { documentIds: [999] };
    await expect(
      updateLegalAction(99, input, TENANT, 5),
    ).rejects.toBeInstanceOf(LegalActionError);
    expect(txLegalAction.update).not.toHaveBeenCalled();
  });

  it("responsibleId de outro tenant → BLOCK antes de qualquer escrita", async () => {
    tenantMembership.findFirst.mockResolvedValue(null);
    const input: LegalActionUpdateInput = { responsibleId: 42 };
    await expect(
      updateLegalAction(99, input, TENANT, 5),
    ).rejects.toBeInstanceOf(LegalActionError);
    expect(txLegalAction.update).not.toHaveBeenCalled();
  });

  it("responsibleId: null (limpando o campo) não valida membership — sempre seguro", async () => {
    const input: LegalActionUpdateInput = { responsibleId: null };
    await updateLegalAction(99, input, TENANT, 5);
    expect(tenantMembership.findFirst).not.toHaveBeenCalled();
  });
});

describe("getLegalAction — Fase 1.2G (Achado 3): documents filtrado por tenant também na leitura", () => {
  it("include.documents carrega where:{client:{tenantId}} — não depende só da validação de escrita", async () => {
    legalAction.findFirst.mockResolvedValue(fullActionRow());
    await getLegalAction(99, TENANT);
    expect(legalAction.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          documents: {
            where: { client: { tenantId: TENANT } },
            select: { id: true, title: true },
          },
        }),
      }),
    );
  });
});
