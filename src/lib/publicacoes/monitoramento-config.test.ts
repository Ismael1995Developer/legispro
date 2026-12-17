/**
 * Configurações do monitoramento jurídico: erros por regra no salvamento,
 * confirmação obrigatória para ligar a movimentação automática e histórico
 * paginado escopado pelo escritório (e pelo plano).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const {
  db,
  requireAdmin,
  resolveTenantContext,
  setSetting,
  getSetting,
  recordAudit,
} = vi.hoisted(() => ({
  // Só métodos de LEITURA (e $transaction espionado): a simulação que
  // tentasse gravar quebraria com "não é função".
  db: {
    legalActionPipeline: { findFirst: vi.fn() },
    legalActionStage: { findMany: vi.fn() },
    integrationSyncRun: { count: vi.fn(), findMany: vi.fn() },
    courtPublication: { findMany: vi.fn() },
    legalAction: { findMany: vi.fn() },
    publicationSuggestion: { findMany: vi.fn() },
    legalActionStageHistory: { findFirst: vi.fn() },
    $transaction: vi.fn(),
  },
  getSetting: vi.fn(),
  requireAdmin: vi.fn(),
  resolveTenantContext: vi.fn(),
  setSetting: vi.fn(),
  recordAudit: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/audit", () => ({
  recordAudit: (...a: unknown[]) => recordAudit(...a),
}));
vi.mock("@/lib/integracoes/settings", () => ({
  getSetting: (...a: unknown[]) => getSetting(...a),
  setSetting: (...a: unknown[]) => setSetting(...a),
}));
vi.mock("@/lib/auth", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/auth")>();
  return { ...real, requireAdmin: () => requireAdmin() };
});
vi.mock("@/lib/tenant/context", () => ({
  resolveTenantContext: (...a: unknown[]) => resolveTenantContext(...a),
}));

import { parseEntitlements } from "@/lib/modules/entitlements";
import { RulesError, savePipelineRules, simulatePipelineRules } from "./rules";
import { POST as simular } from "@/app/api/painel/integracoes/sij/simulacao/route";
import { PATCH } from "@/app/api/painel/integracoes/sij/route";
import { GET as execucoes } from "@/app/api/painel/integracoes/sij/execucoes/route";

const PLUS = { modules: ["essencial", "processos", "documentos", "sij"] };
const BASIC = { modules: ["essencial", "processos", "documentos"] };

beforeEach(() => {
  vi.clearAllMocks();
  getSetting.mockResolvedValue("false");
  requireAdmin.mockResolvedValue({ id: 7 });
  resolveTenantContext.mockResolvedValue({
    tenantId: "t-a",
    modules: parseEntitlements(PLUS),
  });
});

describe("savePipelineRules", () => {
  it("aponta TODAS as regras com problema, por categoria, sem gravar nada", async () => {
    db.legalActionPipeline.findFirst.mockResolvedValue({ active: true });
    // 99 foi desativada (não volta na consulta de etapas ativas do fluxo).
    db.legalActionStage.findMany.mockResolvedValue([
      { id: 12, key: "CONCLUIDA", name: "Concluída", isClosing: true },
      { id: 11, key: "EM_ANDAMENTO", name: "Em andamento", isClosing: false },
    ]);
    const error = await savePipelineRules(
      1,
      [
        { category: "ACORDO", targetStageId: 99, mode: "SUGERIR" },
        { category: "SENTENCA", targetStageId: 12, mode: "AUTOMATICO" },
        { category: "RECURSO", targetStageId: 11, mode: "AUTOMATICO" },
      ],
      "t-a",
      7,
      db as never,
    ).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(RulesError);
    const issues = (error as RulesError).payload?.issues ?? [];
    expect(issues.map((i) => i.category)).toEqual(["ACORDO", "SENTENCA"]);
    expect(issues[0].message).toMatch(/etapa ativa deste fluxo/);
    expect(issues[1].message).toMatch(/encerramento/);
    expect(db.$transaction).not.toHaveBeenCalled();
    // Etapas consultadas só do escritório e do fluxo, e só as ativas.
    expect(db.legalActionStage.findMany.mock.calls[0][0].where).toMatchObject({
      tenantId: "t-a",
      pipelineId: 1,
      active: true,
    });
  });
});

describe("PATCH /api/painel/integracoes/sij", () => {
  const patch = (body: unknown) =>
    PATCH(
      new NextRequest("http://x", {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    );

  it("ligar a movimentação automática sem confirmação é recusado", async () => {
    const res = await patch({ automationEnabled: true });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/Confirme/);
    expect(setSetting).not.toHaveBeenCalled();
  });

  it("com confirmação liga; a confirmação não vai para a auditoria", async () => {
    const res = await patch({
      automationEnabled: true,
      confirmAutomation: true,
    });
    expect(res.status).toBe(200);
    expect(setSetting).toHaveBeenCalledWith(
      "sij_automacao_ativa",
      "true",
      "t-a",
    );
    expect(recordAudit.mock.calls[0][0].changes).toEqual({
      automationEnabled: true,
      syncPaused: undefined,
    });
  });

  it("desligar e pausar não pedem confirmação (pausar não apaga nada)", async () => {
    expect((await patch({ automationEnabled: false })).status).toBe(200);
    expect((await patch({ syncPaused: true })).status).toBe(200);
    expect(setSetting).toHaveBeenCalledWith("sij_sync_pausado", "true", "t-a");
  });
});

describe("GET /api/painel/integracoes/sij/execucoes", () => {
  it("pagina e filtra só as execuções do escritório", async () => {
    db.integrationSyncRun.count.mockResolvedValue(23);
    db.integrationSyncRun.findMany.mockResolvedValue([]);
    const res = await execucoes(
      new NextRequest("http://x?page=3&pageSize=10&status=FAILED&trigger=CRON"),
    );
    expect(await res.json()).toEqual({
      runs: [],
      total: 23,
      page: 3,
      pageSize: 10,
    });
    const args = db.integrationSyncRun.findMany.mock.calls[0][0];
    expect(args.where).toEqual({
      tenantId: "t-a",
      provider: "SIJ",
      status: "FAILED",
      trigger: "CRON",
    });
    expect(args).toMatchObject({ skip: 20, take: 10 });
  });

  it("filtro inválido 400; fora do plano 403", async () => {
    expect((await execucoes(new NextRequest("http://x?status=X"))).status).toBe(
      400,
    );
    resolveTenantContext.mockResolvedValue({
      tenantId: "t-a",
      modules: parseEntitlements(BASIC),
    });
    expect((await execucoes(new NextRequest("http://x"))).status).toBe(403);
  });
});

describe("simulação das regras (somente leitura)", () => {
  const NOW = new Date("2026-12-17T12:00:00Z");
  const stages = [
    {
      id: 10,
      key: "NOVA",
      name: "Nova",
      isClosing: false,
      sortOrder: 1,
      active: true,
    },
    {
      id: 11,
      key: "ANALISE",
      name: "Análise",
      isClosing: false,
      sortOrder: 2,
      active: true,
    },
  ];

  function arrange() {
    db.legalActionPipeline.findFirst.mockResolvedValue({ active: true });
    db.legalActionStage.findMany.mockResolvedValue(stages);
    db.courtPublication.findMany.mockResolvedValue([
      {
        id: 1,
        processId: 50,
        category: "SENTENCA",
        availableAt: new Date("2026-12-16T10:00:00Z"),
      },
      {
        id: 2,
        processId: 50,
        category: "RECURSO",
        availableAt: new Date("2026-12-15T10:00:00Z"),
      },
    ]);
    db.legalAction.findMany.mockResolvedValue([
      {
        id: 100,
        processId: 50,
        stageId: 10,
        workflowInstanceId: null,
        stage: { name: "Nova", sortOrder: 1 },
      },
      {
        id: 101,
        processId: 50,
        stageId: 11,
        workflowInstanceId: null,
        stage: { name: "Análise", sortOrder: 2 },
      },
    ]);
    db.publicationSuggestion.findMany.mockResolvedValue([]);
    db.legalActionStageHistory.findFirst.mockResolvedValue(null);
  }

  const rules = [
    {
      category: "SENTENCA" as const,
      targetStageId: 11,
      mode: "SUGERIR" as const,
    },
    {
      category: "RECURSO" as const,
      targetStageId: 11,
      mode: "AUTOMATICO" as const,
    },
  ];

  it("diz o que faria, com as guardas reais, sem gravar nada", async () => {
    arrange();
    const result = await simulatePipelineRules(
      1,
      rules,
      "t-a",
      db as never,
      NOW,
    );
    const by = (pub: number, action: number) =>
      result.items.find(
        (i) => i.publicationId === pub && i.actionId === action,
      );
    expect(by(1, 100)?.outcome).toBe("SUGERIRIA");
    expect(by(1, 101)).toMatchObject({
      outcome: "SEM_EFEITO",
      reason: expect.stringMatching(/já está/),
    });
    // Automação desligada: a regra automática viraria sugestão, com o motivo.
    expect(by(2, 100)).toMatchObject({
      outcome: "SUGERIRIA_BLOQUEADA",
      reason: expect.stringMatching(/Automação desligada/),
    });
    expect(result.summary).toMatchObject({
      SUGERIRIA: 1,
      SUGERIRIA_BLOQUEADA: 1,
      SEM_EFEITO: 2,
    });
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(recordAudit).not.toHaveBeenCalled();
    // Escopo: escritório, só vinculadas, últimos 30 dias, categorias das regras.
    expect(db.courtPublication.findMany.mock.calls[0][0].where).toEqual({
      tenantId: "t-a",
      processId: { not: null },
      availableAt: { gte: new Date("2026-11-17T12:00:00Z") },
      category: { in: ["SENTENCA", "RECURSO"] },
    });
    expect(db.legalAction.findMany.mock.calls[0][0].where).toMatchObject({
      tenantId: "t-a",
      stage: { pipelineId: 1 },
    });
  });

  it("com a automação ligada moveria; já tratada e pendente não repetem", async () => {
    arrange();
    getSetting.mockImplementation(async (key: string) =>
      key === "sij_automacao_ativa" ? "true" : "false",
    );
    db.publicationSuggestion.findMany.mockResolvedValue([
      { publicationId: 1, actionId: 100, toStageId: 11, status: "OBSERVADA" },
    ]);
    const result = await simulatePipelineRules(
      1,
      rules,
      "t-a",
      db as never,
      NOW,
    );
    const outcome = (pub: number) =>
      result.items.find((i) => i.publicationId === pub && i.actionId === 100)
        ?.outcome;
    expect(outcome(1)).toBe("SEM_EFEITO");
    expect(outcome(2)).toBe("MOVERIA");
    // Publicação mais antiga que a última mudança da ação: não moveria.
    db.legalActionStageHistory.findFirst.mockResolvedValue({
      createdAt: new Date("2026-12-16T00:00:00Z"),
    });
    const again = await simulatePipelineRules(
      1,
      rules,
      "t-a",
      db as never,
      NOW,
    );
    expect(
      again.items.find((i) => i.publicationId === 2 && i.actionId === 100),
    ).toMatchObject({
      outcome: "SUGERIRIA_BLOQUEADA",
      reason: expect.stringMatching(/anterior/),
    });
  });

  it("rota: regras inválidas 400 com problemas por categoria; fora do plano 403", async () => {
    arrange();
    const post = (body: unknown) =>
      simular(
        new NextRequest("http://x", {
          method: "POST",
          body: JSON.stringify(body),
        }),
      );
    const bad = await post({
      pipelineId: 1,
      rules: [{ category: "ACORDO", targetStageId: 999, mode: "SUGERIR" }],
    });
    expect(bad.status).toBe(400);
    expect((await bad.json()).issues[0].category).toBe("ACORDO");
    resolveTenantContext.mockResolvedValue({
      tenantId: "t-a",
      modules: parseEntitlements(BASIC),
    });
    expect((await post({ pipelineId: 1, rules: [] })).status).toBe(403);
  });
});
