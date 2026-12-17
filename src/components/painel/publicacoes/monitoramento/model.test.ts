import { describe, expect, it } from "vitest";
import {
  changedCategories,
  draftOf,
  draftProblems,
  filterCategories,
  newlyAutomatic,
  nextAutomaticRun,
  rulesPayload,
  ruleSituation,
  runDuration,
  type PipelineState,
  type SijState,
} from "./model";

const pipeline: PipelineState = {
  id: 1,
  key: "GERAL",
  name: "Geral",
  stages: [
    { id: 10, key: "NOVA", name: "Nova", isClosing: false },
    { id: 11, key: "EM_ANDAMENTO", name: "Em andamento", isClosing: false },
    { id: 12, key: "CONCLUIDA", name: "Concluída", isClosing: true },
  ],
  rules: [
    { category: "SENTENCA", targetStageId: 11, mode: "SUGERIR" },
    // Etapa desativada depois de salva a regra (causa do erro reportado).
    {
      category: "ACORDO",
      targetStageId: 99,
      mode: "OBSERVAR",
      targetStage: { name: "Antiga", active: false },
    },
  ],
};

const categories = [
  { key: "SENTENCA", label: "Sentença" },
  { key: "ACORDO", label: "Acordo" },
  { key: "AUDIENCIA", label: "Audiência" },
];

function state(patch: Partial<SijState> = {}): SijState {
  return {
    configured: true,
    oab: { count: 1, missing: [] },
    categories,
    pipelines: [pipeline],
    switches: { automationEnabled: false, syncPaused: false },
    runs: [],
    ...patch,
  };
}

describe("regras do monitoramento (tela)", () => {
  it("etapa desativada vira erro NA regra, com o nome dela", () => {
    const problems = draftProblems(draftOf(pipeline), pipeline);
    expect(Object.keys(problems)).toEqual(["ACORDO"]);
    expect(problems.ACORDO).toContain('"Antiga" foi desativada');
    expect(
      ruleSituation({ targetStageId: "99", mode: "OBSERVAR" }, problems.ACORDO),
    ).toBe("ERRO");
  });

  it("movimentar automaticamente para encerramento é recusado na linha", () => {
    const problems = draftProblems(
      { AUDIENCIA: { targetStageId: "12", mode: "AUTOMATICO" } },
      pipeline,
    );
    expect(problems.AUDIENCIA).toMatch(/encerramento/);
    expect(
      draftProblems(
        { AUDIENCIA: { targetStageId: "12", mode: "SUGERIR" } },
        pipeline,
      ),
    ).toEqual({});
  });

  it("detecta alterações e regras que passam a movimentar sozinhas", () => {
    const saved = draftOf(pipeline);
    const draft = {
      ...saved,
      SENTENCA: { targetStageId: "11", mode: "AUTOMATICO" as const },
      AUDIENCIA: { targetStageId: "", mode: "SUGERIR" as const },
    };
    expect(changedCategories(saved, saved)).toEqual([]);
    expect(changedCategories(draft, saved)).toEqual(["SENTENCA"]);
    expect(newlyAutomatic(draft, saved)).toEqual(["SENTENCA"]);
  });

  it("payload leva só categorias com etapa escolhida", () => {
    expect(
      rulesPayload({
        SENTENCA: { targetStageId: "11", mode: "SUGERIR" },
        AUDIENCIA: { targetStageId: "", mode: "SUGERIR" },
      }),
    ).toEqual([{ category: "SENTENCA", targetStageId: 11, mode: "SUGERIR" }]);
  });

  it("filtra por busca sem acento, categoria e situação", () => {
    const draft = draftOf(pipeline);
    const problems = draftProblems(draft, pipeline);
    const base = { query: "", category: "", situation: "TODAS" as const };
    const keys = (f: Partial<typeof base> | { situation: string }) =>
      filterCategories(categories, draft, problems, pipeline, {
        ...base,
        ...f,
      } as never).map((c) => c.key);
    expect(keys({ query: "audiencia" })).toEqual(["AUDIENCIA"]);
    expect(keys({ query: "andamento" })).toEqual(["SENTENCA"]);
    expect(keys({ category: "ACORDO" })).toEqual(["ACORDO"]);
    expect(keys({ situation: "CONFIGURADA" })).toEqual(["SENTENCA"]);
    expect(keys({ situation: "SEM_REGRA" })).toEqual(["AUDIENCIA"]);
    expect(keys({ situation: "ERRO" })).toEqual(["ACORDO"]);
  });
});

describe("visão geral", () => {
  const now = new Date("2026-12-17T12:00:00Z");

  it("próxima atualização = última automática + 12 h", () => {
    const next = nextAutomaticRun(
      state({ lastAutomaticRunAt: "2026-12-17T08:00:00Z" }),
      now,
    );
    expect(next).toEqual({
      kind: "PREVISTA",
      at: new Date("2026-12-17T20:00:00Z"),
    });
    expect(
      nextAutomaticRun(
        state({ lastAutomaticRunAt: "2026-12-16T08:00:00Z" }),
        now,
      ),
    ).toEqual({ kind: "EM_BREVE" });
  });

  it("pausado, sem ativação ou sem OAB não promete horário", () => {
    expect(
      nextAutomaticRun(
        state({ switches: { automationEnabled: false, syncPaused: true } }),
        now,
      ).kind,
    ).toBe("PAUSADA");
    expect(nextAutomaticRun(state({ configured: false }), now).kind).toBe(
      "INDISPONIVEL",
    );
    expect(
      nextAutomaticRun(state({ oab: { count: 0, missing: [] } }), now).kind,
    ).toBe("INDISPONIVEL");
  });

  it("duração da execução", () => {
    expect(
      runDuration({
        startedAt: "2026-12-17T08:00:00Z",
        finishedAt: "2026-12-17T08:02:05Z",
      }),
    ).toBe("2 min 5 s");
    expect(
      runDuration({ startedAt: "2026-12-17T08:00:00Z", finishedAt: null }),
    ).toBeNull();
  });
});
