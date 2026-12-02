"use client";

import { SkeletonPage } from "@/components/ui/Loading";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Columns3,
  KanbanSquare,
  List,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
  UserRoundCheck,
  X,
} from "lucide-react";
import { EntityCombobox, type ComboboxOption } from "./agenda/EntityCombobox";
import { fetchClientOptions } from "./agenda/pickers";
import { Select } from "@/components/ui/Select";
import { BrDateInput } from "@/components/ui/BrDateInput";
import type {
  LegalActionDTO,
  LegalActionListResult,
  LegalActionPipelineDTO,
  LegalActionStageDTO,
} from "@/lib/acoes/types";
import {
  ALL_PIPELINES,
  readPreferredArea,
  readPreferredPipelineKey,
  savePreferredArea,
  savePreferredPipelineKey,
} from "@/lib/acoes/pipeline-preference";
import {
  ACTION_BOARD_VIEW_LABELS,
  type ActionBoardPreferences,
  type ActionBoardView,
} from "@/lib/acoes/board-preferences";
import { ACTION_DUE_FILTERS, type ActionDueFilter } from "@/lib/acoes/board";
import { AREA_LABELS } from "@/lib/processos/labels";
import {
  ACTION_TYPE_GROUPS,
  isListedActionType,
} from "@/lib/acoes/action-types";
import {
  ACTION_SORTS,
  ACTION_SORT_LABELS,
  type ActionSort,
} from "@/lib/acoes/sort";
import { onDataChanged } from "@/lib/painel-events";
import { formatDateBR } from "@/lib/datas";
import AcoesKanban from "./acoes/AcoesKanban";
import ActionIndicators from "./acoes/ActionIndicators";
import ActionsList from "./acoes/ActionsList";
import { useMoveAction } from "./acoes/use-move-action";
import HelpHint from "@/components/guia/HelpHint";

const inputClass =
  "w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

const toolButton =
  "inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary-dark focus-visible:ring-offset-1";

type Option = { id: number; name: string };

const isDue = (value: string | null): value is ActionDueFilter =>
  !!value && (ACTION_DUE_FILTERS as readonly string[]).includes(value);

export default function AcoesBoard({ clientId }: { clientId?: number }) {
  const [data, setData] = useState<LegalActionListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<ActionBoardView>("kanban");
  const [q, setQ] = useState("");
  const [selectedClient, setSelectedClient] = useState<ComboboxOption | null>(
    null,
  );
  const [stageId, setStageId] = useState("");
  const [responsibleId, setResponsibleId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [priority, setPriority] = useState("");
  const [actionType, setActionType] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [dueFrom, setDueFrom] = useState("");
  const [dueTo, setDueTo] = useState("");
  const [due, setDue] = useState<ActionDueFilter | null>(null);
  const [mine, setMine] = useState(false);
  const [sort, setSort] = useState<ActionSort>("due_asc");
  const [page, setPage] = useState(1);
  const [options, setOptions] = useState<{
    departments: Option[];
    responsibles: Option[];
  }>({ departments: [], responsibles: [] });
  const [creatingStage, setCreatingStage] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Pipeline (fluxo) exibido. "" = ainda carregando; ALL_PIPELINES = todas as
  // áreas (só visão lista: etapas de fluxos diferentes não se alinham).
  const [pipelines, setPipelines] = useState<LegalActionPipelineDTO[] | null>(
    null,
  );
  const [pipelineId, setPipelineId] = useState("");
  // Preferência salva por escritório e usuário (A5.1C). Só grava depois de
  // ler a atual, para não sobrescrever com o padrão.
  const [prefsReady, setPrefsReady] = useState(false);
  // Última preferência gravada (ou lida): só grava quando muda de verdade.
  const savedPrefs = useRef<string | null>(null);

  // ---------- Carga inicial: fluxos + preferência + opções de filtro ----------
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    setCreatedFrom(params.get("createdFrom") ?? "");
    setCreatedTo(params.get("createdTo") ?? "");
    setDueFrom(params.get("dueFrom") ?? "");
    setDueTo(params.get("dueTo") ?? "");
    const urlDue = params.get("due");
    if (isDue(urlDue)) setDue(urlDue);
    else if (params.get("overdue") === "true") setDue("late");

    const json = (url: string) =>
      fetch(url, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
    Promise.all([
      json("/api/painel/acoes/pipelines"),
      json("/api/painel/acoes/preferencias"),
      json("/api/painel/acoes/opcoes"),
    ]).then(([pipelineBody, prefBody, optionBody]) => {
      if (cancelled) return;
      const list: LegalActionPipelineDTO[] = pipelineBody?.pipelines ?? [];
      const prefs: ActionBoardPreferences | null =
        prefBody?.preferences ?? null;
      setPipelines(list);
      setOptions({
        departments: optionBody?.departments ?? [],
        responsibles: optionBody?.responsibles ?? [],
      });
      if (prefs) {
        setSort(prefs.sort);
        setMine(prefs.mine);
      }
      const preferred = prefs?.pipelineKey ?? readPreferredPipelineKey();
      let chosen: string;
      if (preferred === ALL_PIPELINES) chosen = ALL_PIPELINES;
      else {
        const area = readPreferredArea();
        const pipeline =
          list.find((p) => p.key === preferred) ??
          (area
            ? list.find((p) => p.area === area && p.isDefaultForArea)
            : undefined) ??
          list.find((p) => p.key === "GERAL") ??
          list[0];
        chosen = pipeline ? String(pipeline.id) : ALL_PIPELINES;
      }
      const initialView: ActionBoardView =
        chosen === ALL_PIPELINES ? "list" : (prefs?.view ?? "kanban");
      setPipelineId(chosen);
      setView(initialView);
      savedPrefs.current = JSON.stringify({
        view: initialView,
        sort: prefs?.sort ?? "due_asc",
        mine: prefs?.mine ?? false,
        pipelineKey:
          chosen === ALL_PIPELINES
            ? ALL_PIPELINES
            : (list.find((p) => String(p.id) === chosen)?.key ?? null),
      });
      setPrefsReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Fluxos mudam (outra aba, configurações): atualiza a lista e mantém a
  // escolha enquanto ela existir.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      fetch("/api/painel/acoes/pipelines", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((body) => {
          const list: LegalActionPipelineDTO[] | undefined = body?.pipelines;
          if (!list) return;
          setPipelines(list);
          setPipelineId((current) =>
            current === ALL_PIPELINES ||
            list.some((p) => String(p.id) === current)
              ? current
              : String(list.find((p) => p.key === "GERAL")?.id ?? "") ||
                ALL_PIPELINES,
          );
        })
        .catch(() => {});
    };
    document.addEventListener("visibilitychange", refresh);
    const stop = onDataChanged(refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      stop();
    };
  }, []);

  const pipelineKey = useMemo(() => {
    if (pipelineId === ALL_PIPELINES) return ALL_PIPELINES;
    return pipelines?.find((p) => String(p.id) === pipelineId)?.key ?? null;
  }, [pipelineId, pipelines]);

  // Grava a preferência (debounce): visualização, ordem, fluxo e "Minhas".
  useEffect(() => {
    if (!prefsReady || clientId) return;
    const body = JSON.stringify({ view, sort, mine, pipelineKey });
    if (body === savedPrefs.current) return;
    const timer = setTimeout(() => {
      void fetch("/api/painel/acoes/preferencias", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body,
      })
        .then((response) => {
          if (response.ok) savedPrefs.current = body;
        })
        .catch(() => {});
    }, 500);
    return () => clearTimeout(timer);
  }, [clientId, mine, pipelineKey, prefsReady, sort, view]);

  const allPipelines = pipelineId === ALL_PIPELINES;
  const defaultPipelineId = useCallback(
    () =>
      String(
        pipelines?.find((p) => p.key === "GERAL")?.id ??
          pipelines?.[0]?.id ??
          "",
      ),
    [pipelines],
  );

  const choosePipeline = (value: string) => {
    setPipelineId(value);
    setStageId("");
    setPage(1);
    if (value === ALL_PIPELINES) {
      setView("list");
      savePreferredPipelineKey(ALL_PIPELINES);
      return;
    }
    const pipeline = pipelines?.find((p) => String(p.id) === value);
    if (pipeline) {
      savePreferredPipelineKey(pipeline.key);
      if (pipeline.area) savePreferredArea(pipeline.area);
    }
  };
  const chooseView = (next: ActionBoardView) => {
    setView(next);
    setPage(1);
    // Quadro precisa de um fluxo só: "todas as áreas" volta ao padrão.
    if (next !== "list" && allPipelines) {
      const fallback = defaultPipelineId();
      if (fallback) choosePipeline(fallback);
    }
  };
  const pipelineGroups = useMemo(() => {
    const groups = new Map<string, LegalActionPipelineDTO[]>();
    for (const pipeline of pipelines ?? []) {
      const label = pipeline.area
        ? (AREA_LABELS[pipeline.area] ?? pipeline.area)
        : "Geral";
      groups.set(label, [...(groups.get(label) ?? []), pipeline]);
    }
    return [...groups.entries()];
  }, [pipelines]);

  const board = view !== "list";
  const apiView = board ? "kanban" : "list";
  const effectiveClientId = clientId ?? selectedClient?.id;
  const params = useMemo(() => {
    const value = new URLSearchParams({ view: apiView, page: String(page) });
    if (pipelineId && !allPipelines) value.set("pipelineId", pipelineId);
    if (q.trim()) value.set("q", q.trim());
    if (effectiveClientId) value.set("clientId", String(effectiveClientId));
    if (stageId) value.set("stageId", stageId);
    if (mine) value.set("mine", "true");
    else if (responsibleId) value.set("responsibleId", responsibleId);
    if (departmentId) value.set("departmentId", departmentId);
    if (priority) value.set("priority", priority);
    if (actionType.trim()) value.set("actionType", actionType.trim());
    if (createdFrom) value.set("createdFrom", createdFrom);
    if (createdTo) value.set("createdTo", createdTo);
    if (dueFrom) value.set("dueFrom", dueFrom);
    if (dueTo) value.set("dueTo", dueTo);
    if (due) value.set("due", due);
    if (sort !== "due_asc") value.set("sort", sort);
    return value;
  }, [
    actionType,
    allPipelines,
    apiView,
    createdFrom,
    createdTo,
    departmentId,
    due,
    dueFrom,
    dueTo,
    effectiveClientId,
    mine,
    page,
    pipelineId,
    priority,
    q,
    responsibleId,
    sort,
    stageId,
  ]);

  // Só a resposta da ÚLTIMA busca vale: digitar no filtro dispara várias, e
  // uma lenta não pode sobrescrever o resultado do filtro atual.
  const requestSeq = useRef(0);
  const [dataView, setDataView] = useState<"kanban" | "list" | null>(null);
  const load = useCallback(async () => {
    // Sem o pipeline resolvido ainda, um quadro sem filtro misturaria fluxos.
    if (!pipelineId) return;
    const seq = ++requestSeq.current;
    setLoading(true);
    try {
      const response = await fetch(`/api/painel/acoes?${params}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Não foi possível carregar as ações");
      if (seq !== requestSeq.current) return;
      setError(null);
      setData(result);
      setDataView(params.get("view") === "list" ? "list" : "kanban");
    } catch (cause) {
      if (seq !== requestSeq.current) return;
      setError(cause instanceof Error ? cause.message : "Erro ao carregar");
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [params, pipelineId]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  const reload = useCallback(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") reload();
    };
    document.addEventListener("visibilitychange", refresh);
    const stop = onDataChanged(refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      stop();
    };
  }, [reload]);
  const showError = useCallback((message: string | null) => {
    setError(message);
  }, []);
  const move = useMoveAction({ setData, onError: showError, onReload: reload });
  const moveFromList = useCallback(
    (action: LegalActionDTO, target: number) =>
      void move(action, target, data?.stages ?? []),
    [data?.stages, move],
  );

  const newHref = effectiveClientId
    ? `/painel/acoes/novo?clienteId=${effectiveClientId}`
    : "/painel/acoes/novo";

  // Dados ainda da outra visualização (lista tem 20 itens por página): não
  // desenha um quadro pela metade enquanto o Kanban carrega.
  const ready = data !== null && dataView === apiView;
  const truncated =
    board && ready && data.total > data.actions.length
      ? data.total - data.actions.length
      : 0;
  const activeFilters = [
    q.trim(),
    selectedClient,
    actionType.trim(),
    stageId,
    !mine && responsibleId,
    departmentId,
    priority,
    due,
    mine,
    createdFrom,
    createdTo,
    dueFrom,
    dueTo,
  ].filter(Boolean).length;
  // Dentro do painel avançado (o resto tem controle próprio na barra).
  const advancedActive = [
    selectedClient,
    actionType.trim(),
    stageId,
    !mine && responsibleId,
    departmentId,
    priority,
    createdFrom,
    createdTo,
    dueFrom,
    dueTo,
  ].filter(Boolean).length;

  const clearFilters = () => {
    setQ("");
    setSelectedClient(null);
    setActionType("");
    setStageId("");
    setResponsibleId("");
    setDepartmentId("");
    setPriority("");
    setDue(null);
    setMine(false);
    setCreatedFrom("");
    setCreatedTo("");
    setDueFrom("");
    setDueTo("");
    setPage(1);
  };
  const touch =
    <T,>(setter: (value: T) => void) =>
    (value: T) => {
      setter(value);
      setPage(1);
    };
  const showStageInList = useCallback((stage: LegalActionStageDTO) => {
    setStageId(String(stage.id));
    setView("list");
    setPage(1);
  }, []);

  const canCreate = data?.canCreate ?? false;
  const canEdit = data?.canEdit ?? false;
  const pipelineName = allPipelines
    ? "Todas as áreas"
    : pipelines?.find((p) => String(p.id) === pipelineId)?.name;

  const pipelineSelect = (
    <label className="flex min-w-0 items-center gap-2 text-sm text-gray-700">
      <span className="sr-only sm:not-sr-only sm:shrink-0">Fluxo</span>
      <select
        value={pipelineId}
        onChange={(e) => choosePipeline(e.target.value)}
        disabled={!pipelines}
        aria-label="Área e fluxo exibidos"
        className="min-h-10 w-full min-w-0 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 sm:w-auto sm:max-w-[16rem]"
      >
        {!pipelines && <option value="">Carregando…</option>}
        <option value={ALL_PIPELINES}>Todas as áreas (lista)</option>
        {pipelineGroups.map(([label, items]) => (
          <optgroup key={label} label={label}>
            {items.map((pipeline) => (
              <option key={pipeline.id} value={pipeline.id}>
                {pipeline.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );

  const viewSwitch = (
    <SegmentedControl<ActionBoardView>
      ariaLabel="Visualização das ações"
      iconOnlyOnMobile
      value={view}
      onChange={chooseView}
      options={[
        {
          value: "kanban",
          label: ACTION_BOARD_VIEW_LABELS.kanban,
          icon: <KanbanSquare className="h-4 w-4" aria-hidden />,
        },
        {
          value: "compact",
          label: ACTION_BOARD_VIEW_LABELS.compact,
          icon: <Columns3 className="h-4 w-4" aria-hidden />,
        },
        {
          value: "list",
          label: ACTION_BOARD_VIEW_LABELS.list,
          icon: <List className="h-4 w-4" aria-hidden />,
        },
      ]}
    />
  );

  // FQ-008: altura do quadro pela área útil do PanelShell, nunca 100dvh
  // aqui. `data-board-viewport` (A5.1C) faz o shell ocupar só a janela
  // nesta tela (globals.css): o quadro não estica a página e o cabeçalho
  // das etapas não sai de vista. `[flex-direction:column]` em vez de
  // `flex-col`: globals ainda força `height:auto !important` nele.
  const fullHeight = board && !clientId;
  return (
    <div
      data-preserve-flex-height={fullHeight ? "" : undefined}
      data-board-viewport={fullHeight ? "" : undefined}
      className={
        board
          ? clientId
            ? "flex max-h-[70dvh] min-h-[320px] gap-3 [flex-direction:column]"
            : // Celular: a barra rola para cima e o quadro fica com a altura
              // útil inteira (h-full do conteúdo do shell), em vez de sobrar
              // um quadro de 280 px embaixo da barra.
              "flex min-h-0 flex-1 gap-3 [flex-direction:column] max-md:block max-md:space-y-3"
          : "space-y-3"
      }
    >
      <div className="shrink-0 space-y-3">
        {!clientId && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <div className="order-1 mr-auto min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-xl font-bold leading-tight text-primary">
                  Gestão de ações
                </h1>
                <HelpHint guide="acoes.quadro" />
              </div>
              <p className="truncate text-xs text-gray-600" aria-live="polite">
                {ready
                  ? `${data.total} ${data.total === 1 ? "ação" : "ações"}${
                      pipelineName ? ` · ${pipelineName}` : ""
                    }`
                  : "Carregando…"}
              </p>
            </div>
            {/* Celular: título e "Nova ação" na 1ª linha, controles na 2ª.
                Telas maiores: controles e, por último, a ação principal. */}
            <div className="order-3 flex w-full items-center gap-2 sm:order-2 sm:w-auto">
              <div className="min-w-0 flex-1 sm:flex-none">
                {pipelineSelect}
              </div>
              {viewSwitch}
              {/* No celular, "Nova etapa" fica só no fim do quadro. */}
              {board && data?.canManageStages && (
                <button
                  type="button"
                  onClick={() => setCreatingStage(true)}
                  disabled={!ready}
                  className={`${toolButton} hidden border-gray-200 bg-white text-gray-700 hover:border-primary/40 hover:text-primary disabled:opacity-50 sm:inline-flex`}
                >
                  <Plus className="h-4 w-4" aria-hidden /> Nova etapa
                </button>
              )}
            </div>
            {canCreate && (
              <Link
                href={newHref}
                className="order-2 inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary-dark focus-visible:ring-offset-2 sm:order-3"
              >
                <Plus className="h-4 w-4" aria-hidden />
                <span>Nova ação</span>
              </Link>
            )}
          </div>
        )}
        {clientId && <div>{pipelineSelect}</div>}

        <ActionIndicators
          summary={data?.summary}
          active={due}
          onSelect={touch(setDue)}
        />

        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-0 flex-[1_1_16rem]">
            <span className="sr-only">Buscar ações</span>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
              aria-hidden
            />
            <input
              type="search"
              value={q}
              onChange={(e) => touch(setQ)(e.target.value)}
              placeholder="Buscar por cliente, empresa, processo ou título"
              className={`${inputClass} min-h-10 pl-9`}
            />
          </label>
          <button
            type="button"
            aria-pressed={mine}
            onClick={() => touch(setMine)(!mine)}
            className={`${toolButton} ${
              mine
                ? "border-primary bg-primary text-white"
                : "border-gray-200 bg-white text-gray-700 hover:border-primary/40"
            }`}
          >
            <UserRoundCheck className="h-4 w-4" aria-hidden /> Minhas ações
          </button>
          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
            aria-controls="acoes-filtros"
            className={`${toolButton} border-gray-200 bg-white text-gray-700 hover:border-primary/40`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden /> Filtros
            {advancedActive > 0 && (
              <strong className="rounded-full bg-secondary px-1.5 text-xs text-primary">
                {advancedActive}
              </strong>
            )}
          </button>
          {activeFilters > 0 && (
            <button
              type="button"
              onClick={clearFilters}
              className={`${toolButton} border-transparent bg-transparent text-primary-light hover:underline`}
            >
              <X className="h-4 w-4" aria-hidden /> Limpar filtros
            </button>
          )}
          {loading && ready && (
            <span
              className="inline-flex items-center gap-1 text-xs text-gray-500"
              role="status"
            >
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden />{" "}
              Atualizando…
            </span>
          )}
        </div>

        {filtersOpen && (
          <section
            id="acoes-filtros"
            aria-label="Filtros avançados"
            className="rounded-xl border border-gray-200 bg-white p-3 sm:p-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {!clientId && (
                <EntityCombobox
                  value={selectedClient}
                  onChange={(option) => touch(setSelectedClient)(option)}
                  fetchOptions={fetchClientOptions}
                  placeholder="Filtrar cliente"
                />
              )}
              <Select
                value={actionType}
                onChange={(e) => touch(setActionType)(e.target.value)}
                aria-label="Tipo de ação"
                placeholder="Todos os tipos"
              >
                {ACTION_TYPE_GROUPS.map((group) => (
                  <optgroup key={group.area} label={group.area}>
                    {group.types.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </optgroup>
                ))}
                {actionType.trim() && !isListedActionType(actionType) && (
                  <option value={actionType}>{actionType}</option>
                )}
              </Select>
              <Select
                value={stageId}
                onChange={(e) => touch(setStageId)(e.target.value)}
                aria-label="Etapa"
                placeholder="Todas as etapas"
              >
                {data?.stages.map((stage) => (
                  <option key={stage.id} value={stage.id}>
                    {stage.name}
                  </option>
                ))}
              </Select>
              <Select
                value={departmentId}
                onChange={(e) => touch(setDepartmentId)(e.target.value)}
                aria-label="Departamento"
                placeholder="Todos os departamentos"
              >
                {options.departments.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </Select>
              <Select
                value={mine ? "" : responsibleId}
                onChange={(e) => touch(setResponsibleId)(e.target.value)}
                disabled={mine}
                aria-label="Responsável"
                placeholder={
                  mine ? "Minhas ações (você)" : "Todos os responsáveis"
                }
              >
                {options.responsibles.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name}
                  </option>
                ))}
              </Select>
              <Select
                value={priority}
                onChange={(e) => touch(setPriority)(e.target.value)}
                aria-label="Prioridade"
                placeholder="Todas as prioridades"
              >
                <option value="urgente">Urgente</option>
                <option value="alta">Alta</option>
                <option value="normal">Normal</option>
                <option value="baixa">Baixa</option>
              </Select>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-gray-600">
                  Prazo de
                  <BrDateInput
                    value={dueFrom}
                    onChange={touch(setDueFrom)}
                    className={`${inputClass} mt-0.5`}
                  />
                </label>
                <label className="text-xs text-gray-600">
                  até
                  <BrDateInput
                    value={dueTo}
                    onChange={touch(setDueTo)}
                    className={`${inputClass} mt-0.5`}
                  />
                </label>
              </div>
              <label className="flex flex-col gap-0.5 text-xs text-gray-600">
                Ordenar
                <Select
                  value={sort}
                  onChange={(e) => touch(setSort)(e.target.value as ActionSort)}
                  aria-label="Ordenar ações"
                  placeholder=""
                  options={ACTION_SORTS.map((value) => ({
                    value,
                    label: ACTION_SORT_LABELS[value],
                  }))}
                />
              </label>
            </div>
            {(createdFrom || createdTo) && (
              <p className="mt-2 text-xs text-gray-600">
                Também filtrando por data de criação
                {createdFrom ? ` desde ${formatDateBR(createdFrom)}` : ""}
                {createdTo ? ` até ${formatDateBR(createdTo)}` : ""}.
              </p>
            )}
          </section>
        )}

        {error && (
          <div
            className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
            role="alert"
          >
            {error}
          </div>
        )}
        {truncated > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            O quadro mostra {data!.actions.length} de {data!.total} ações; as
            contagens das etapas são as reais. Use os filtros ou a lista para
            ver as outras {truncated}.
          </div>
        )}
      </div>

      {!ready ? (
        error ? null : (
          <SkeletonPage
            variant="board"
            header={false}
            label="Carregando ações"
          />
        )
      ) : data.total === 0 && activeFilters > 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white px-4 py-12 text-center">
          <p className="text-sm font-medium text-gray-800">
            Nenhuma ação com estes filtros.
          </p>
          <p className="mt-1 text-xs text-gray-600">
            Ajuste a busca ou os filtros para ver outras ações.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-3 text-sm font-semibold text-primary-light hover:underline"
          >
            Limpar filtros
          </button>
        </div>
      ) : board ? (
        <div
          className={
            clientId ? "min-h-0 flex-1" : "min-h-[18rem] flex-1 max-md:h-full"
          }
          aria-busy={loading}
        >
          <AcoesKanban
            data={data}
            setData={setData}
            canManageStages={Boolean(data.canManageStages)}
            canEdit={canEdit}
            compact={view === "compact"}
            onShowAll={showStageInList}
            onError={showError}
            onReload={reload}
            creatingStage={creatingStage}
            onCreatingStageChange={setCreatingStage}
          />
        </div>
      ) : data.actions.length ? (
        <ActionsList
          data={data}
          allPipelines={allPipelines}
          canEdit={canEdit}
          sort={sort}
          onSort={touch(setSort)}
          onMove={moveFromList}
          page={page}
          onPage={setPage}
        />
      ) : (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white py-12 text-center">
          <p className="text-sm text-gray-600">Nenhuma ação encontrada.</p>
          {canCreate && (
            <Link
              href={newHref}
              className="mt-2 inline-block text-sm font-semibold text-primary-light hover:underline"
            >
              Criar ação
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
