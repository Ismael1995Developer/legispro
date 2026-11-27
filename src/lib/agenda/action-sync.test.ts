import { beforeEach, describe, expect, it, vi } from "vitest";

const legalAction = vi.hoisted(() => ({
  findFirst: vi.fn(),
  update: vi.fn(),
  updateMany: vi.fn(),
}));
const agendaEvent = vi.hoisted(() => ({
  findFirst: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  // BUG-003: o espelho grava por upsert (legalActionId é único).
  upsert: vi.fn(),
}));
const legalActionStage = vi.hoisted(() => ({ findFirst: vi.fn() }));
const legalActionStageHistory = vi.hoisted(() => ({
  create: vi.fn(),
  findMany: vi.fn(),
}));
const client = vi.hoisted(() => ({ findFirst: vi.fn() }));
const processModel = vi.hoisted(() => ({ findFirst: vi.fn() }));
const cancelReminders = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({
  prisma: {
    legalAction,
    agendaEvent,
    legalActionStage,
    legalActionStageHistory,
    client,
    process: processModel,
  },
}));
vi.mock("@/lib/audit", () => ({
  recordAudit: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("./reminder-repository", () => ({
  cancelReminders: (...args: unknown[]) => cancelReminders(...args),
}));

import {
  agendaStatusForActionStage,
  applyAgendaEventToAction,
  mirrorLegalActionOnAgenda,
} from "./action-sync";

const TENANT = "t1";
const DUE = new Date("2026-12-01T15:00:00.000Z");

function actionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 7,
    tenantId: TENANT,
    title: "Protocolar contestação",
    description: "Peça",
    dueDate: DUE,
    priority: "alta",
    clientId: 3,
    processId: 9,
    responsibleId: 4,
    createdById: 4,
    workflowInstanceId: null,
    stageId: 10,
    stage: { key: "NOVA", pipelineId: 1 },
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  agendaEvent.create.mockResolvedValue({ id: 50 });
  agendaEvent.update.mockResolvedValue({ id: 50 });
  agendaEvent.upsert.mockResolvedValue({ id: 50 });
  legalAction.updateMany.mockResolvedValue({ count: 1 });
  legalActionStageHistory.create.mockResolvedValue({});
});

describe("agendaStatusForActionStage", () => {
  it("concluir e cancelar a ação fecham o evento", () => {
    expect(agendaStatusForActionStage("CONCLUIDA", "EM_ANDAMENTO")).toBe(
      "CONCLUIDO",
    );
    expect(agendaStatusForActionStage("CANCELADA", "A_FAZER")).toBe(
      "CANCELADO",
    );
  });

  it("ação em andamento não derruba a coluna do kanban", () => {
    expect(agendaStatusForActionStage("NOVA", "EM_ANDAMENTO")).toBe(
      "EM_ANDAMENTO",
    );
    expect(agendaStatusForActionStage("NOVA", "CONCLUIDO")).toBe("A_FAZER");
  });
});

describe("mirrorLegalActionOnAgenda", () => {
  it("cria o prazo na agenda ligado ao cliente e ao processo", async () => {
    legalAction.findFirst.mockResolvedValue(actionRow());
    agendaEvent.findFirst.mockResolvedValue(null);

    await mirrorLegalActionOnAgenda(7, TENANT);

    expect(agendaEvent.upsert).toHaveBeenCalledWith({
      where: { legalActionId: 7 },
      update: expect.objectContaining({ status: "A_FAZER", start: DUE }),
      create: expect.objectContaining({
        tenantId: TENANT,
        title: "Protocolar contestação",
        start: DUE,
        allDay: true,
        category: "PRAZO",
        categorySource: "AUTO",
        origin: "INTERNO",
        status: "A_FAZER",
        clientId: 3,
        processId: 9,
        legalActionId: 7,
      }),
      select: { id: true },
    });
  });

  it("sem prazo, cancela o evento que ainda está aberto", async () => {
    legalAction.findFirst.mockResolvedValue(actionRow({ dueDate: null }));
    agendaEvent.findFirst.mockResolvedValue({ id: 50, status: "A_FAZER" });

    await mirrorLegalActionOnAgenda(7, TENANT);

    expect(agendaEvent.update).toHaveBeenCalledWith({
      where: { id: 50 },
      data: { status: "CANCELADO" },
    });
    // BUG-004: cancela na mesma transação (`db`) do espelho.
    expect(cancelReminders).toHaveBeenCalledWith(
      "agendaEvent",
      50,
      expect.anything(),
    );
    expect(agendaEvent.upsert).not.toHaveBeenCalled();
  });

  it("ação concluída marca o evento como concluído", async () => {
    legalAction.findFirst.mockResolvedValue(
      actionRow({ stage: { key: "CONCLUIDA", pipelineId: 1 } }),
    );
    agendaEvent.findFirst.mockResolvedValue({ id: 50, status: "A_FAZER" });

    await mirrorLegalActionOnAgenda(7, TENANT);

    expect(agendaEvent.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { legalActionId: 7 },
        update: expect.objectContaining({ status: "CONCLUIDO", clientId: 3 }),
      }),
    );
    expect(cancelReminders).toHaveBeenCalledWith(
      "agendaEvent",
      50,
      expect.anything(),
    );
  });
});

describe("applyAgendaEventToAction", () => {
  it("concluir o evento conclui a ação avulsa", async () => {
    agendaEvent.findFirst.mockResolvedValue({
      id: 50,
      status: "CONCLUIDO",
      title: "Protocolar contestação",
      start: DUE,
      priority: "alta",
      clientId: 3,
      processId: 9,
      responsibleId: 4,
      legalActionId: 7,
    });
    legalAction.findFirst.mockResolvedValue(actionRow());
    legalActionStage.findFirst.mockResolvedValue({ id: 20 });

    await applyAgendaEventToAction(prismaClient(), 50, TENANT, 4);

    expect(legalAction.updateMany).toHaveBeenCalledWith({
      where: { id: 7, tenantId: TENANT, stageId: 10 },
      data: { stageId: 20 },
    });
    expect(legalActionStage.findFirst).toHaveBeenCalledWith({
      where: {
        tenantId: TENANT,
        pipelineId: 1,
        key: "CONCLUIDA",
        active: true,
      },
      select: { id: true },
    });
  });

  it("evento sem ação não mexe em etapa", async () => {
    agendaEvent.findFirst.mockResolvedValue({
      id: 50,
      status: "CONCLUIDO",
      title: "Reunião",
      start: DUE,
      priority: "normal",
      clientId: null,
      processId: null,
      responsibleId: null,
      legalActionId: null,
    });

    await applyAgendaEventToAction(prismaClient(), 50, TENANT, 4);

    expect(legalAction.findFirst).not.toHaveBeenCalled();
  });
});

function prismaClient() {
  return {
    legalAction,
    agendaEvent,
    legalActionStage,
    legalActionStageHistory,
    client,
    process: processModel,
  } as never;
}
