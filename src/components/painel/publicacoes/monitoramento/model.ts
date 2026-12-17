/**
 * Monitoramento jurídico (Configurações): tipos da API e regras puras da tela
 * — rascunho das regras, problemas por regra, situação e próxima atualização.
 * Sem React: testável em unidade. O backend continua sendo a autoridade
 * (`savePipelineRules` revalida tudo); aqui só se antecipa o erro na linha.
 */

import { TERMINAL_ACTION_STAGE_KEYS } from "@/lib/acoes/constants";

export type Mode = "OBSERVAR" | "SUGERIR" | "AUTOMATICO";
export const MODE_ORDER: Mode[] = ["OBSERVAR", "SUGERIR", "AUTOMATICO"];

export const MODE_INFO: Record<
  Mode,
  { label: string; effect: string; description: string }
> = {
  OBSERVAR: {
    label: "Observar",
    effect: "Só registra o que faria",
    description:
      "Nada muda nas ações. A regra registra o que teria feito, para validar com publicações reais antes de ligar.",
  },
  SUGERIR: {
    label: "Sugerir movimentação",
    effect: "Alguém da equipe aprova",
    description:
      "Cria uma sugestão para a ação. Uma pessoa da equipe aceita ou recusa; nada se move sozinho.",
  },
  AUTOMATICO: {
    label: "Movimentar automaticamente",
    effect: "Move na hora, com auditoria",
    description:
      "Move a ação assim que a publicação chega, com auditoria e opção de desfazer. Só vale com a movimentação automática ligada; nunca para etapa de encerramento, nunca para trás e nunca com publicação mais antiga que a última mudança da ação — nesses casos vira sugestão.",
  },
};

export interface Stage {
  id: number;
  key: string;
  name: string;
  isClosing: boolean;
}

export interface SavedRule {
  category: string;
  targetStageId: number;
  mode: Mode;
  /** Etapa-alvo como está hoje (pode ter sido desativada depois). */
  targetStage?: { name: string; active: boolean } | null;
}

export interface PipelineState {
  id: number;
  key: string;
  name: string;
  stages: Stage[];
  rules: SavedRule[];
}

export interface Run {
  id: number;
  trigger: string;
  status: string;
  startedAt: string;
  finishedAt?: string | null;
  windowFrom?: string | null;
  windowTo?: string | null;
  fetched: number;
  created: number;
  updated?: number;
  skipped?: number;
  linked: number;
  suggested: number;
  applied: number;
  errorCode?: string | null;
  errorMessage: string | null;
  triggeredBy: { name: string } | null;
}

export interface SijState {
  configured: boolean;
  oab: {
    count: number;
    missing: Array<{ kind: "USER" | "LAWYER"; id: number; name: string }>;
  };
  categories: Array<{ key: string; label: string }>;
  pipelines: PipelineState[];
  switches: { automationEnabled: boolean; syncPaused: boolean };
  runs: Run[];
  newPublications?: number;
  lastAutomaticRunAt?: string | null;
}

export interface DraftRule {
  targetStageId: string;
  mode: Mode;
}
export type Draft = Record<string, DraftRule>;

export const EMPTY_RULE: DraftRule = { targetStageId: "", mode: "SUGERIR" };

const TERMINAL = TERMINAL_ACTION_STAGE_KEYS as readonly string[];

export function isClosingStage(stage: Pick<Stage, "key" | "isClosing">) {
  return stage.isClosing || TERMINAL.includes(stage.key);
}

/** Rascunho a partir do salvo. Regra com etapa desativada FICA no rascunho
 * (com o id antigo), para a tela apontar o problema em vez de escondê-lo. */
export function draftOf(pipeline: PipelineState | undefined): Draft {
  const draft: Draft = {};
  for (const rule of pipeline?.rules ?? []) {
    draft[rule.category] = {
      targetStageId: String(rule.targetStageId),
      mode: rule.mode,
    };
  }
  return draft;
}

function normalized(draft: Draft): Record<string, DraftRule> {
  const out: Record<string, DraftRule> = {};
  for (const [category, rule] of Object.entries(draft)) {
    if (rule.targetStageId) out[category] = rule;
  }
  return out;
}

/** Categorias cujo rascunho difere do salvo (sem regra = "" ou ausente). */
export function changedCategories(draft: Draft, saved: Draft): string[] {
  const a = normalized(draft);
  const b = normalized(saved);
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter(
    (key) =>
      a[key]?.targetStageId !== b[key]?.targetStageId ||
      (a[key] && a[key].mode !== b[key]?.mode),
  );
}

/** Corpo do PUT: só as categorias com etapa escolhida. */
export function rulesPayload(draft: Draft) {
  return Object.entries(normalized(draft)).map(([category, rule]) => ({
    category,
    targetStageId: Number(rule.targetStageId),
    mode: rule.mode,
  }));
}

/** Categorias que PASSAM a movimentar automaticamente com este salvamento. */
export function newlyAutomatic(draft: Draft, saved: Draft): string[] {
  const a = normalized(draft);
  const b = normalized(saved);
  return Object.keys(a).filter(
    (key) => a[key].mode === "AUTOMATICO" && b[key]?.mode !== "AUTOMATICO",
  );
}

/** Problema de uma regra do rascunho, ou null. Espelha `savePipelineRules`. */
export function ruleProblem(
  rule: DraftRule | undefined,
  pipeline: PipelineState,
  category: string,
): string | null {
  if (!rule?.targetStageId) return null;
  const stage = pipeline.stages.find(
    (item) => String(item.id) === rule.targetStageId,
  );
  if (!stage) {
    const saved = pipeline.rules.find(
      (item) =>
        item.category === category &&
        String(item.targetStageId) === rule.targetStageId,
    );
    const name = saved?.targetStage?.name;
    return `${name ? `A etapa "${name}"` : "A etapa escolhida"} foi desativada ou não pertence a este fluxo. Escolha outra etapa ou remova a regra.`;
  }
  if (rule.mode === "AUTOMATICO" && isClosingStage(stage)) {
    return `"${stage.name}" é etapa de encerramento: a regra pode observar ou sugerir, mas não movimentar automaticamente.`;
  }
  return null;
}

export function draftProblems(
  draft: Draft,
  pipeline: PipelineState,
): Record<string, string> {
  const problems: Record<string, string> = {};
  for (const [category, rule] of Object.entries(draft)) {
    const problem = ruleProblem(rule, pipeline, category);
    if (problem) problems[category] = problem;
  }
  return problems;
}

export type RuleSituation = "CONFIGURADA" | "SEM_REGRA" | "ERRO";

export function ruleSituation(
  rule: DraftRule | undefined,
  problem: string | null | undefined,
): RuleSituation {
  if (problem) return "ERRO";
  return rule?.targetStageId ? "CONFIGURADA" : "SEM_REGRA";
}

export interface RuleFilter {
  query: string;
  category: string;
  situation: "TODAS" | RuleSituation;
}

/** Sem acento e minúsculo, para a busca. */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

export function filterCategories(
  categories: SijState["categories"],
  draft: Draft,
  problems: Record<string, string>,
  pipeline: PipelineState,
  filter: RuleFilter,
) {
  const query = fold(filter.query);
  return categories.filter((category) => {
    if (filter.category && category.key !== filter.category) return false;
    const rule = draft[category.key];
    const situation = ruleSituation(rule, problems[category.key]);
    if (filter.situation !== "TODAS" && situation !== filter.situation) {
      return false;
    }
    if (!query) return true;
    const stage = pipeline.stages.find(
      (item) => String(item.id) === rule?.targetStageId,
    );
    return (
      fold(category.label).includes(query) ||
      (!!stage && fold(stage.name).includes(query))
    );
  });
}

/* --------------------------- visão geral ----------------------------- */

export type MonitoringStatus = "ATIVO" | "PAUSADO" | "NAO_ATIVADO" | "SEM_OAB";

export function monitoringStatus(state: SijState): MonitoringStatus {
  if (!state.configured) return "NAO_ATIVADO";
  if (state.switches.syncPaused) return "PAUSADO";
  if (state.oab.count === 0) return "SEM_OAB";
  return "ATIVO";
}

/** Cadência do agendador de produção (`deploy/legispro/docker-compose.yml`:
 * a cada 12 h, contadas do início do container — não há horário fixo). */
export const AUTOMATIC_INTERVAL_MS = 12 * 60 * 60 * 1000;

export type NextRun =
  | { kind: "PAUSADA" }
  | { kind: "INDISPONIVEL" }
  | { kind: "SEM_HISTORICO" }
  | { kind: "PREVISTA"; at: Date }
  | { kind: "EM_BREVE" };

export function nextAutomaticRun(state: SijState, now = new Date()): NextRun {
  const status = monitoringStatus(state);
  if (status === "PAUSADO") return { kind: "PAUSADA" };
  if (status !== "ATIVO") return { kind: "INDISPONIVEL" };
  if (!state.lastAutomaticRunAt) return { kind: "SEM_HISTORICO" };
  const last = new Date(state.lastAutomaticRunAt);
  if (Number.isNaN(last.getTime())) return { kind: "SEM_HISTORICO" };
  const at = new Date(last.getTime() + AUTOMATIC_INTERVAL_MS);
  return at.getTime() > now.getTime()
    ? { kind: "PREVISTA", at }
    : { kind: "EM_BREVE" };
}

export const RUN_STATUS: Record<string, { label: string; className: string }> =
  {
    OK: {
      label: "Concluída",
      className: "border-emerald-200 bg-emerald-50 text-emerald-800",
    },
    PARTIAL: {
      label: "Parcial",
      className: "border-amber-200 bg-amber-50 text-amber-800",
    },
    FAILED: {
      label: "Falhou",
      className: "border-rose-200 bg-rose-50 text-rose-800",
    },
    RUNNING: {
      label: "Em andamento",
      className: "border-sky-200 bg-sky-50 text-sky-800",
    },
  };

export function runStatus(status: string) {
  return (
    RUN_STATUS[status] ?? {
      label: status,
      className: "border-gray-200 bg-gray-50 text-gray-700",
    }
  );
}

export function runOrigin(run: Pick<Run, "trigger" | "triggeredBy">) {
  return run.trigger === "CRON"
    ? "Automática"
    : `Manual${run.triggeredBy ? ` (${run.triggeredBy.name})` : ""}`;
}

/** "2 min 5 s", "45 s" ou null (em andamento / sem fim). */
export function runDuration(run: Pick<Run, "startedAt" | "finishedAt">) {
  if (!run.finishedAt) return null;
  const ms =
    new Date(run.finishedAt).getTime() - new Date(run.startedAt).getTime();
  if (!Number.isFinite(ms) || ms < 0) return null;
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes} min${seconds % 60 ? ` ${seconds % 60} s` : ""}`;
}

/* ----------------------------- simulação ------------------------------ */

export type SimulationOutcome =
  "OBSERVARIA" | "SUGERIRIA" | "MOVERIA" | "SUGERIRIA_BLOQUEADA" | "SEM_EFEITO";

export interface SimulationResult {
  days: number;
  publications: number;
  automationEnabled: boolean;
  summary: Record<SimulationOutcome, number>;
  items: Array<{
    publicationId: number;
    availableAt: string;
    category: string;
    processId: number;
    actionId: number;
    fromStage: string;
    toStage: string;
    outcome: SimulationOutcome;
    reason: string | null;
  }>;
  truncated: boolean;
}

export const OUTCOME_INFO: Record<
  SimulationOutcome,
  { label: string; className: string }
> = {
  MOVERIA: {
    label: "Moveria automaticamente",
    className: "border-primary/30 bg-primary/10 text-primary",
  },
  SUGERIRIA: {
    label: "Sugeriria movimentação",
    className: "border-sky-200 bg-sky-50 text-sky-900",
  },
  SUGERIRIA_BLOQUEADA: {
    label: "Viraria sugestão",
    className: "border-amber-200 bg-amber-50 text-amber-900",
  },
  OBSERVARIA: {
    label: "Só registraria",
    className: "border-gray-200 bg-gray-50 text-gray-700",
  },
  SEM_EFEITO: {
    label: "Sem efeito",
    className: "border-gray-200 bg-white text-gray-600",
  },
};

export const OUTCOME_ORDER: SimulationOutcome[] = [
  "MOVERIA",
  "SUGERIRIA",
  "SUGERIRIA_BLOQUEADA",
  "OBSERVARIA",
  "SEM_EFEITO",
];

/** Chave do que foi simulado: muda quando o fluxo ou o rascunho muda. */
export function simulationKey(pipelineId: string, draft: Draft): string {
  return `${pipelineId}|${JSON.stringify(
    rulesPayload(draft).sort((a, b) => a.category.localeCompare(b.category)),
  )}`;
}
