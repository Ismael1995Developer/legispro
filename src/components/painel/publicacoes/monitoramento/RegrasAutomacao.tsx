"use client";

/**
 * Regras de automação de UM fluxo: categoria da publicação → etapa + modo.
 * Só etapas ativas do fluxo escolhido aparecem; regra salva cuja etapa foi
 * desativada aparece marcada, com o problema na própria linha.
 */

import { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FlaskConical,
  Lightbulb,
  Loader2,
  Search,
  Undo2,
  Workflow,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import Simulacao from "./Simulacao";
import {
  EMPTY_RULE,
  MODE_INFO,
  MODE_ORDER,
  filterCategories,
  isClosingStage,
  ruleSituation,
  type Draft,
  type DraftRule,
  type Mode,
  type PipelineState,
  type RuleFilter,
  type SijState,
  type SimulationResult,
} from "./model";

const MODE_ICON: Record<Mode, typeof Eye> = {
  OBSERVAR: Eye,
  SUGERIR: Lightbulb,
  AUTOMATICO: Zap,
};

const SITUATION_OPTIONS: Array<{
  value: RuleFilter["situation"];
  label: string;
}> = [
  { value: "TODAS", label: "Todas" },
  { value: "CONFIGURADA", label: "Configuradas" },
  { value: "SEM_REGRA", label: "Sem regra" },
  { value: "ERRO", label: "Com erro" },
];

const inputClass =
  "min-h-11 w-full rounded-lg border border-gray-300 bg-white pl-3 pr-9 text-sm text-gray-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-500";

export default function RegrasAutomacao({
  state,
  pipeline,
  pipelineId,
  draft,
  problems,
  changed,
  saving,
  automationEnabled,
  onPipelineChange,
  onRuleChange,
  onDiscard,
  onSave,
  simulation,
  simulationStale,
  simulating,
  onSimulate,
  onCloseSimulation,
}: {
  state: SijState;
  pipeline: PipelineState | undefined;
  pipelineId: string;
  draft: Draft;
  /** Problemas por categoria (validação local + resposta do servidor). */
  problems: Record<string, string>;
  changed: string[];
  saving: boolean;
  automationEnabled: boolean;
  onPipelineChange: (id: string) => void;
  onRuleChange: (category: string, rule: DraftRule) => void;
  onDiscard: () => void;
  onSave: () => void;
  simulation: SimulationResult | null;
  simulationStale: boolean;
  simulating: boolean;
  onSimulate: () => void;
  onCloseSimulation: () => void;
}) {
  const [filter, setFilter] = useState<RuleFilter>({
    query: "",
    category: "",
    situation: "TODAS",
  });

  const counts = useMemo(() => {
    const result = { CONFIGURADA: 0, SEM_REGRA: 0, ERRO: 0 };
    for (const category of state.categories) {
      result[ruleSituation(draft[category.key], problems[category.key])] += 1;
    }
    return result;
  }, [state.categories, draft, problems]);

  const visible = pipeline
    ? filterCategories(state.categories, draft, problems, pipeline, filter)
    : [];
  const dirty = changed.length > 0;
  const filtering =
    filter.query !== "" ||
    filter.category !== "" ||
    filter.situation !== "TODAS";

  return (
    <div className="space-y-5">
      <section aria-labelledby="modos-titulo" className="space-y-3">
        <h2 id="modos-titulo" className="text-sm font-bold text-gray-900">
          Como funcionam os modos
        </h2>
        <ul className="grid gap-3 md:grid-cols-3">
          {MODE_ORDER.map((mode) => {
            const Icon = MODE_ICON[mode];
            return (
              <li
                key={mode}
                className="rounded-xl border border-gray-200 bg-white p-3"
              >
                <p className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                  <span className="rounded-lg bg-primary/10 p-1.5 text-primary">
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  {MODE_INFO[mode].label}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-gray-600">
                  {MODE_INFO[mode].description}
                </p>
              </li>
            );
          })}
        </ul>
        {!automationEnabled && (
          <p className="flex gap-2 rounded-lg border border-sky-200 bg-sky-50 p-2.5 text-xs text-sky-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />A
            movimentação automática está desligada na Visão geral: regras em
            &quot;Movimentar automaticamente&quot; ficam como sugestão até ela
            ser ligada.
          </p>
        )}
      </section>

      <section
        aria-labelledby="regras-titulo"
        className="rounded-xl border border-gray-200 bg-white"
      >
        <div className="space-y-4 border-b border-gray-100 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2
                id="regras-titulo"
                className="text-sm font-bold text-gray-900"
              >
                Regras por fluxo
              </h2>
              <p className="mt-0.5 text-xs text-gray-600">
                Valem para as próximas publicações vinculadas a ações deste
                fluxo.
              </p>
            </div>
            <label className="flex flex-col gap-1 text-xs font-semibold text-gray-700 sm:w-64">
              <span className="flex items-center gap-1.5">
                <Workflow className="h-3.5 w-3.5" aria-hidden /> Fluxo
              </span>
              <select
                value={pipelineId}
                onChange={(event) => onPipelineChange(event.target.value)}
                className={inputClass}
              >
                {state.pipelines.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-3 md:grid-cols-[1fr_14rem]">
            <label className="relative block">
              <span className="sr-only">Pesquisar regras</span>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500"
                aria-hidden
              />
              <input
                type="search"
                value={filter.query}
                onChange={(event) =>
                  setFilter((f) => ({ ...f, query: event.target.value }))
                }
                placeholder="Pesquisar categoria ou etapa"
                className={`${inputClass} pl-9`}
              />
            </label>
            <label className="block">
              <span className="sr-only">Filtrar por categoria</span>
              <select
                value={filter.category}
                onChange={(event) =>
                  setFilter((f) => ({ ...f, category: event.target.value }))
                }
                className={inputClass}
              >
                <option value="">Todas as categorias</option>
                {state.categories.map((category) => (
                  <option key={category.key} value={category.key}>
                    {category.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <SegmentedControl
            ariaLabel="Filtrar por situação da regra"
            className="flex-wrap"
            value={filter.situation}
            onChange={(situation) => setFilter((f) => ({ ...f, situation }))}
            options={SITUATION_OPTIONS.map((option) => ({
              ...option,
              count:
                option.value === "TODAS"
                  ? state.categories.length
                  : counts[option.value],
            }))}
          />
          {counts.ERRO > 0 && filter.situation !== "ERRO" && (
            <p
              role="alert"
              className="flex flex-wrap items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
              {counts.ERRO === 1
                ? "1 regra precisa de ajuste antes de salvar."
                : `${counts.ERRO} regras precisam de ajuste antes de salvar.`}
              <button
                type="button"
                onClick={() =>
                  setFilter({ query: "", category: "", situation: "ERRO" })
                }
                className="min-h-8 rounded font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                Mostrar só essas
              </button>
            </p>
          )}
        </div>

        {simulation && (
          <Simulacao
            result={simulation}
            stale={simulationStale}
            running={simulating}
            categories={state.categories}
            onRerun={onSimulate}
            onClose={onCloseSimulation}
          />
        )}

        {!pipeline ? (
          <p className="p-4 text-sm text-gray-600">
            Nenhum fluxo ativo. Crie um em Configurações → Fluxos por área.
          </p>
        ) : visible.length === 0 ? (
          <div className="p-6 text-center text-sm text-gray-600">
            Nenhuma regra com esses filtros.{" "}
            {filtering && (
              <button
                type="button"
                onClick={() =>
                  setFilter({ query: "", category: "", situation: "TODAS" })
                }
                className="min-h-8 font-semibold text-primary underline underline-offset-2"
              >
                Limpar filtros
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {visible.map((category) => (
              <RuleRow
                key={category.key}
                pipeline={pipeline}
                category={category}
                rule={draft[category.key] ?? EMPTY_RULE}
                problem={problems[category.key]}
                changed={changed.includes(category.key)}
                onChange={(rule) => onRuleChange(category.key, rule)}
              />
            ))}
          </ul>
        )}

        {/* Barra de salvar: sticky no rodapé, z-10 (abaixo do cabeçalho z-30). */}
        <div
          className={`sticky bottom-0 z-10 flex flex-col gap-2 rounded-b-xl border-t p-3 transition-colors sm:flex-row sm:items-center sm:justify-between ${
            dirty
              ? "border-amber-200 bg-amber-50/95 backdrop-blur"
              : "border-gray-100 bg-white/95 backdrop-blur"
          }`}
        >
          <p className="flex items-center gap-2 text-sm" aria-live="polite">
            {dirty ? (
              <>
                <AlertCircle className="h-4 w-4 text-amber-700" aria-hidden />
                <span className="font-semibold text-amber-900">
                  {changed.length === 1
                    ? "1 alteração não salva"
                    : `${changed.length} alterações não salvas`}
                </span>
              </>
            ) : (
              <>
                <CheckCircle2
                  className="h-4 w-4 text-emerald-700"
                  aria-hidden
                />
                <span className="text-gray-700">Tudo salvo</span>
              </>
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onSimulate}
              disabled={simulating || saving || !pipeline || counts.ERRO > 0}
              title={
                counts.ERRO > 0
                  ? "Corrija as regras com erro para simular"
                  : "Ver o que as regras fariam com as publicações recentes, sem alterar nada"
              }
              leftIcon={
                simulating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FlaskConical className="h-4 w-4" />
                )
              }
              className="min-h-11"
            >
              {simulating ? "Simulando…" : "Simular"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onDiscard}
              disabled={!dirty || saving}
              leftIcon={<Undo2 className="h-4 w-4" />}
              className="min-h-11"
            >
              Descartar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={onSave}
              disabled={!dirty || saving || !pipeline}
              leftIcon={
                saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : undefined
              }
              className="min-h-11 flex-1 sm:flex-none"
            >
              {saving ? "Salvando…" : "Salvar regras deste fluxo"}
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}

function RuleRow({
  pipeline,
  category,
  rule,
  problem,
  changed,
  onChange,
}: {
  pipeline: PipelineState;
  category: { key: string; label: string };
  rule: DraftRule;
  problem?: string;
  changed: boolean;
  onChange: (rule: DraftRule) => void;
}) {
  const situation = ruleSituation(rule, problem);
  const target = pipeline.stages.find(
    (stage) => String(stage.id) === rule.targetStageId,
  );
  const closing = !!target && isClosingStage(target);
  // Etapa salva que saiu do fluxo: opção desabilitada, para o select mostrar
  // a verdade (antes mostrava "sem regra" e o salvamento falhava).
  const stale =
    rule.targetStageId && !target
      ? (pipeline.rules.find((r) => r.category === category.key)?.targetStage
          ?.name ?? "Etapa removida")
      : null;
  const errorId = `regra-${category.key}-erro`;
  const ModeIcon = MODE_ICON[rule.mode];

  const tone =
    situation === "ERRO"
      ? "border-l-rose-500 bg-rose-50/60"
      : situation === "CONFIGURADA"
        ? "border-l-primary bg-white"
        : "border-l-transparent bg-gray-50/60";

  return (
    <li
      id={`regra-${category.key}`}
      className={`scroll-mt-24 border-l-4 px-4 py-3 transition-colors ${tone}`}
    >
      <div className="grid gap-3 md:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_minmax(0,1fr)] md:items-start">
        <div className="flex flex-wrap items-center gap-2 md:pt-2.5">
          <span className="text-sm font-semibold text-gray-900">
            {category.label}
          </span>
          {situation === "CONFIGURADA" && (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
              Configurada
            </span>
          )}
          {situation === "SEM_REGRA" && (
            <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[11px] font-semibold text-gray-700">
              Sem regra
            </span>
          )}
          {situation === "ERRO" && (
            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
              Com erro
            </span>
          )}
          {changed && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
              Não salva
            </span>
          )}
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-gray-600">
            Etapa de destino
          </span>
          <select
            value={rule.targetStageId}
            aria-invalid={!!problem}
            aria-describedby={problem ? errorId : undefined}
            onChange={(event) =>
              onChange({ ...rule, targetStageId: event.target.value })
            }
            className={`${inputClass} ${problem ? "border-rose-400" : ""}`}
          >
            <option value="">Sem regra</option>
            {stale && (
              <option value={rule.targetStageId} disabled>
                {stale} (desativada)
              </option>
            )}
            {pipeline.stages.map((stage) => (
              <option key={stage.id} value={stage.id}>
                {stage.name}
                {isClosingStage(stage) ? " (encerramento)" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 flex items-center gap-1 text-xs font-semibold text-gray-600">
            <ModeIcon className="h-3.5 w-3.5" aria-hidden /> Modo
          </span>
          <select
            value={rule.mode}
            disabled={!rule.targetStageId}
            aria-describedby={problem ? errorId : undefined}
            onChange={(event) =>
              onChange({ ...rule, mode: event.target.value as Mode })
            }
            className={inputClass}
          >
            {MODE_ORDER.map((mode) => (
              <option
                key={mode}
                value={mode}
                disabled={mode === "AUTOMATICO" && closing}
              >
                {MODE_INFO[mode].label}
              </option>
            ))}
          </select>
          {rule.targetStageId && !problem && (
            <span className="mt-1 block text-xs text-gray-600">
              {MODE_INFO[rule.mode].effect}
            </span>
          )}
        </label>
      </div>
      {problem && (
        <p
          id={errorId}
          className="mt-2 flex gap-1.5 text-xs font-medium text-rose-800"
        >
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          {problem}
        </p>
      )}
    </li>
  );
}
