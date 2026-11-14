import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
const recordAudit = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@/lib/audit", () => ({ recordAudit }));

import { moveLegalAction } from "./repository";

/**
 * Banco simulado de UMA ação na etapa 10. `updateMany` é condicional e atômico
 * como o Postgres: só atualiza se a linha ainda satisfaz o `where` (inclusive
 * a etapa de origem). Sem `$transaction`, o repositório roda direto nele.
 */
function fakeDb() {
  const row = {
    id: 1,
    tenantId: "t1",
    stageId: 10,
    clientId: 5,
    processId: null,
  };
  const history: { fromStageId: number; toStageId: number }[] = [];
  const db = {
    legalAction: {
      findFirst: vi.fn(async () => ({
        ...row,
        workflowInstanceId: null,
        workflowTaskId: null,
      })),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { stageId?: number };
          data: { stageId: number };
        }) => {
          await Promise.resolve(); // deixa o outro movimento ler antes de escrever
          if (where.stageId !== undefined && where.stageId !== row.stageId)
            return { count: 0 };
          row.stageId = data.stageId;
          return { count: 1 };
        },
      ),
    },
    client: { findFirst: vi.fn(async () => ({ id: 5 })) },
    legalActionStage: {
      findFirst: vi.fn(async () => ({ id: 20 })),
      findMany: vi.fn(async () => [
        { id: 10, pipelineId: 1, key: "A" },
        { id: 20, pipelineId: 1, key: "B" },
        { id: 30, pipelineId: 1, key: "C" },
      ]),
    },
    legalActionStageHistory: {
      create: vi.fn(
        async ({
          data,
        }: {
          data: { fromStageId: number; toStageId: number };
        }) => {
          history.push(data);
          return {};
        },
      ),
    },
  };
  return { db: db as never, row, history };
}

describe("moveLegalAction — corrida entre dois movimentos (Feature-031.7)", () => {
  it("duas pessoas movendo a mesma ação: uma vence, a outra leva 409 e não deixa histórico", async () => {
    const { db, row, history } = fakeDb();

    const results = await Promise.allSettled([
      moveLegalAction(1, 20, "t1", 7, db, 10),
      moveLegalAction(1, 30, "t1", 8, db, 10),
    ]);

    // O vencedor também pode lançar depois do commit (o banco simulado não
    // monta o DTO final); o que importa é quem perdeu a corrida: 409.
    const conflicts = results.filter(
      (r) =>
        r.status === "rejected" &&
        (r.reason as { status?: number }).status === 409,
    );
    expect(conflicts).toHaveLength(1);
    // Só UMA transição registrada, a partir da etapa 10.
    expect(history).toHaveLength(1);
    expect(history[0].fromStageId).toBe(10);
    expect([20, 30]).toContain(row.stageId);
  });

  it("o UPDATE é condicionado à etapa de origem lida", async () => {
    const { db } = fakeDb();
    await moveLegalAction(1, 20, "t1", 7, db, 10).catch(() => undefined);
    const call = (
      db as unknown as {
        legalAction: { updateMany: { mock: { calls: unknown[][] } } };
      }
    ).legalAction.updateMany.mock.calls[0][0] as {
      where: Record<string, unknown>;
    };
    expect(call.where).toEqual({ id: 1, tenantId: "t1", stageId: 10 });
  });
});
