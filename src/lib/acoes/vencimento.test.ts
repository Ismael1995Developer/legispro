/**
 * Vencimento de Ação jurídica é DIA CIVIL: "atrasada" só a partir do dia
 * seguinte em São Paulo — nunca ao meio-dia do próprio vencimento (antes:
 * `dueDate < agora`). Selo (`isLate`) e filtro (`overdue`) usam a mesma
 * regra. Prisma mockado; roda com TZ=UTC.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const legalAction = vi.hoisted(() => ({
  count: vi.fn(),
  findMany: vi.fn(),
  // A5.1C: contagem real por etapa no Kanban.
  groupBy: vi.fn().mockResolvedValue([]),
}));
const legalActionStage = vi.hoisted(() => ({ findMany: vi.fn() }));
const legalActionPipeline = vi.hoisted(() => ({
  // Escritório JÁ com fluxo: não dispara a semeadura automática.
  findMany: vi.fn().mockResolvedValue([
    {
      id: 1,
      key: "GERAL",
      name: "Geral",
      area: null,
      kind: "GERAL",
      sortOrder: 0,
      active: true,
      isDefaultForArea: false,
    },
  ]),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { legalAction, legalActionStage, legalActionPipeline },
}));

import { listLegalActions } from "./repository";
import { legalActionFiltersSchema } from "./validation";

const stage = {
  id: 1,
  key: "NOVA",
  name: "Nova",
  color: "gray",
  sortOrder: 0,
  active: true,
};

function actionRow(id: number, dueDate: Date | null) {
  return {
    id,
    title: `Ação ${id}`,
    actionType: "Inicial",
    clientId: 1,
    client: { name: "Cliente", company: null },
    contractSignedAt: null,
    processId: null,
    process: null,
    responsibleId: null,
    responsible: null,
    priority: "normal",
    dueDate,
    description: null,
    notes: null,
    stage,
    checklist: [],
    documents: [],
    workflowInstanceId: null,
    createdAt: new Date("2026-09-01T12:00:00.000Z"),
    updatedAt: new Date("2026-09-01T12:00:00.000Z"),
  };
}

const sp = (key: string) => new Date(`${key}T12:00:00-03:00`); // parseBrazilDate

/** A5.1C: recortes de prazo entram por `AND` (não sobrescrevem a faixa de
 * datas nem o escopo). Junta todas as condições de `dueDate` da árvore. */
function dueConditions(where: unknown): unknown[] {
  if (!where || typeof where !== "object") return [];
  const node = where as { dueDate?: unknown; AND?: unknown[] };
  return [
    ...(node.dueDate ? [node.dueDate] : []),
    ...(node.AND ?? []).flatMap(dueConditions),
  ];
}

describe("Ações — vencimento por dia civil em São Paulo", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // 30/09/2026 22:00 em São Paulo (o UTC já é 01/10).
    vi.setSystemTime(new Date("2026-10-01T01:00:00.000Z"));
    legalAction.count.mockResolvedValue(3);
    legalActionStage.findMany.mockResolvedValue([stage]);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("vence 30/09 → NÃO atrasada às 22:00 de 30/09; vence 29/09 → atrasada; legado 00:00Z de 30/09 → não atrasada", async () => {
    legalAction.findMany.mockResolvedValue([
      actionRow(1, sp("2026-09-30")),
      actionRow(2, sp("2026-09-29")),
      actionRow(3, new Date("2026-09-30T00:00:00.000Z")),
      actionRow(4, null),
    ]);
    const result = await listLegalActions(
      "t1",
      legalActionFiltersSchema.parse({}),
    );
    const late = Object.fromEntries(
      result.actions.map((action) => [action.id, action.isLate]),
    );
    expect(late).toEqual({ 1: false, 2: true, 3: false, 4: false });
  });

  it("filtro 'atrasadas' usa o mesmo limite: dia civil de hoje em SP (meia-noite UTC)", async () => {
    legalAction.findMany.mockResolvedValue([]);
    await listLegalActions(
      "t1",
      legalActionFiltersSchema.parse({ overdue: "true" }),
    );
    const where = legalAction.findMany.mock.calls[0][0].where;
    expect(dueConditions(where)).toEqual([
      { lt: new Date("2026-09-30T00:00:00.000Z") },
    ]);
  });

  it("faixa de vencimento é por dia civil (inclui o legado 00:00Z do 1º dia)", async () => {
    legalAction.findMany.mockResolvedValue([]);
    await listLegalActions(
      "t1",
      legalActionFiltersSchema.parse({
        dueFrom: "2026-10-01",
        dueTo: "2026-10-31",
      }),
    );
    const where = legalAction.findMany.mock.calls[0][0].where;
    expect(where.dueDate).toEqual({
      gte: new Date("2026-10-01T00:00:00.000Z"),
      lt: new Date("2026-11-01T00:00:00.000Z"),
    });
  });
});
