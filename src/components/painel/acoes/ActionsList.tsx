"use client";

import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, Building2 } from "lucide-react";
import type {
  LegalActionDTO,
  LegalActionListResult,
  LegalActionStageDTO,
} from "@/lib/acoes/types";
import type { ActionSort } from "@/lib/acoes/sort";
import { ProcessNumberCopy } from "@/components/painel/identificacao/ProcessNumberCopy";
import { DueBadge, PRIORITY_LABELS } from "./ActionKanbanCard";
import { stageColorClasses } from "./stage-colors";

/** Colunas que ordenam ao clicar: [crescente, decrescente]. */
const SORTABLE: Record<string, readonly [ActionSort, ActionSort?]> = {
  Ação: ["alpha_title"],
  Cliente: ["alpha_client"],
  Prazo: ["due_asc", "due_desc"],
  Prioridade: ["priority"],
};

function StageBadge({ stage }: { stage: LegalActionStageDTO }) {
  return (
    <span className="inline-flex max-w-[14rem] items-start gap-1.5 text-gray-800">
      <span
        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${stageColorClasses(stage.color).dot}`}
        aria-hidden
      />
      <span className="break-words">{stage.name}</span>
    </span>
  );
}

function StageCell({
  action,
  stages,
  canMove,
  onMove,
}: {
  action: LegalActionDTO;
  stages: readonly LegalActionStageDTO[];
  canMove: boolean;
  onMove: (action: LegalActionDTO, stageId: number) => void;
}) {
  if (!canMove) return <StageBadge stage={action.stage} />;
  // Alternativa acessível ao arraste: escolher a etapa num seletor comum.
  return (
    <select
      value={action.stage.id}
      onChange={(event) => onMove(action, Number(event.target.value))}
      aria-label={`Etapa da ação ${action.title}, de ${action.clientName}`}
      className="w-full min-w-[10.5rem] max-w-[14rem] rounded-md border border-gray-200 bg-white px-2 py-1 text-sm text-gray-800 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
    >
      {stages.map((stage) => (
        <option key={stage.id} value={stage.id}>
          {stage.name}
        </option>
      ))}
    </select>
  );
}

export default function ActionsList({
  data,
  allPipelines,
  canEdit,
  sort,
  onSort,
  onMove,
  page,
  onPage,
}: {
  data: LegalActionListResult;
  allPipelines: boolean;
  canEdit: boolean;
  sort: ActionSort;
  onSort: (sort: ActionSort) => void;
  onMove: (action: LegalActionDTO, stageId: number) => void;
  page: number;
  onPage: (page: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));
  // Etapas de fluxos diferentes não se misturam: só move com um fluxo fixo.
  const canMove = canEdit && !allPipelines;
  const headers = [
    "Ação",
    "Cliente",
    ...(allPipelines ? ["Fluxo"] : []),
    "Etapa",
    "Prazo",
    "Responsável",
    "Departamento",
    "Prioridade",
    "Processo",
  ];

  const header = (label: string) => {
    const options = SORTABLE[label];
    if (!options) return label;
    const active = options.includes(sort);
    const next =
      active && options[1]
        ? sort === options[0]
          ? options[1]
          : options[0]
        : options[0];
    const Icon = !active
      ? ArrowUpDown
      : sort === options[1]
        ? ArrowDown
        : ArrowUp;
    return (
      <button
        type="button"
        onClick={() => onSort(next)}
        className="inline-flex items-center gap-1 rounded uppercase hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        title={`Ordenar por ${label.toLowerCase()}`}
      >
        {label}
        <Icon
          className={`h-3 w-3 ${active ? "text-primary" : "text-gray-400"}`}
        />
      </button>
    );
  };
  const ariaSort = (label: string) => {
    const options = SORTABLE[label];
    if (!options || !options.includes(sort)) return undefined;
    return sort === options[1] ? "descending" : "ascending";
  };

  return (
    <>
      {/* Celular: linhas empilhadas, sem rolagem lateral. */}
      <ul className="space-y-2 md:hidden" aria-label="Ações">
        {data.actions.map((action) => (
          <li
            key={action.id}
            className="rounded-lg border border-gray-200 bg-white p-3 shadow-sm"
          >
            <Link
              href={`/painel/acoes/${action.id}`}
              className="block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <strong className="block text-sm font-semibold text-gray-900">
                {action.clientName}
              </strong>
              <span className="block text-xs text-gray-700">
                {action.title}
              </span>
            </Link>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-600">
              <DueBadge action={action} />
              <span>{action.responsibleName ?? "Sem responsável"}</span>
              {action.department && (
                <span className="inline-flex items-center gap-1">
                  <Building2 className="h-3 w-3 text-gray-400" />
                  {action.department.name}
                </span>
              )}
            </div>
            <div className="mt-2 text-sm">
              <StageCell
                action={action}
                stages={data.stages}
                canMove={canMove}
                onMove={onMove}
              />
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto overscroll-x-contain rounded-xl border border-gray-200 bg-white md:block">
        <table className="w-full min-w-[66rem] text-sm">
          <thead className="sticky top-0 z-10 bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
            <tr>
              {headers.map((label) => (
                <th
                  key={label}
                  scope="col"
                  aria-sort={ariaSort(label)}
                  className="whitespace-nowrap px-3 py-2.5"
                >
                  {header(label)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {data.actions.map((action) => (
              <tr key={action.id} className="align-top hover:bg-gray-50">
                <td className="px-3 py-2.5">
                  <Link
                    href={`/painel/acoes/${action.id}`}
                    className="font-medium text-gray-900 hover:text-primary hover:underline"
                  >
                    {action.title}
                  </Link>
                  <span className="block text-xs text-gray-500">
                    {action.actionType}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  {action.clientName}
                  {action.company && (
                    <span className="block text-xs text-gray-500">
                      {action.company}
                    </span>
                  )}
                </td>
                {allPipelines && (
                  <td className="px-3 py-2.5">
                    {action.pipeline?.name ?? "—"}
                  </td>
                )}
                <td className="px-3 py-2.5">
                  <StageCell
                    action={action}
                    stages={data.stages}
                    canMove={canMove}
                    onMove={onMove}
                  />
                </td>
                <td className="px-3 py-2.5">
                  <DueBadge action={action} />
                </td>
                <td className="px-3 py-2.5">{action.responsibleName || "—"}</td>
                <td className="px-3 py-2.5">
                  {action.department?.name ?? "—"}
                </td>
                <td className="px-3 py-2.5">
                  {PRIORITY_LABELS[action.priority] ?? action.priority}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-xs">
                  {action.processNumber ? (
                    <ProcessNumberCopy number={action.processNumber} />
                  ) : action.processId ? (
                    "Pré-processo"
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <nav
        className="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-600"
        aria-label="Paginação das ações"
      >
        <span>
          {data.total} {data.total === 1 ? "ação" : "ações"} · página{" "}
          {data.page} de {totalPages}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
            className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
          >
            Anterior
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPage(page + 1)}
            className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
          >
            Próxima
          </button>
        </div>
      </nav>
    </>
  );
}
