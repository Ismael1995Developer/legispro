"use client";

import {
  memo,
  useEffect,
  useId,
  useRef,
  useState,
  type HTMLAttributes,
} from "react";
import Link from "next/link";
import { ProcessNumberCopy } from "@/components/painel/identificacao/ProcessNumberCopy";
import { useDraggable } from "@dnd-kit/core";
import {
  Menu,
  MenuButton,
  MenuHeading,
  MenuItem,
  MenuItems,
  MenuSection,
  MenuSeparator,
} from "@headlessui/react";
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarOff,
  ChevronDown,
  GripVertical,
  Inbox,
  ListChecks,
  MoreHorizontal,
  Scale,
} from "lucide-react";
import type { LegalActionDTO, LegalActionStageDTO } from "@/lib/acoes/types";
import { TERMINAL_ACTION_STAGE_KEYS } from "@/lib/acoes/constants";
import { formatDateBR } from "@/lib/datas";
import { formatCnj } from "@/lib/processos/cnj";
import {
  actionDragId,
  dueLabel,
  dueStatus,
  initials,
  type DueStatus,
} from "./kanban-utils";
import { stageColorClasses } from "./stage-colors";

const TERMINAL: readonly string[] = TERMINAL_ACTION_STAGE_KEYS;

export const PRIORITY_LABELS: Record<string, string> = {
  baixa: "Baixa",
  normal: "Normal",
  alta: "Alta",
  urgente: "Urgente",
};

/** Faixa à esquerda do card: a prioridade se lê sem abrir nada. */
const priorityStripe: Record<string, string> = {
  baixa: "before:bg-gray-300",
  normal: "before:bg-sky-400",
  alta: "before:bg-orange-500",
  urgente: "before:bg-rose-600",
};

const priorityDot: Record<string, string> = {
  baixa: "bg-gray-300",
  normal: "bg-sky-400",
  alta: "bg-orange-500",
  urgente: "bg-rose-600",
};

/* `py-[3px]`, não `py-0.5`: o globals.css pinta de cinza todo
   `.inline-flex.items-center.px-1.5.py-0.5` e a cor do prazo sumia. */
export const dueChip: Record<DueStatus, { className: string; label: string }> =
  {
    late: {
      className: "border-rose-300 bg-rose-50 text-rose-800",
      label: "Prazo vencido",
    },
    soon: {
      className: "border-amber-300 bg-amber-50 text-amber-900",
      label: "Prazo próximo",
    },
    ok: {
      className: "border-gray-200 bg-white text-gray-700",
      label: "Prazo",
    },
    none: {
      className: "border-dashed border-gray-200 bg-white text-gray-500",
      label: "Sem prazo",
    },
  };

export function DueIcon({ status }: { status: DueStatus }) {
  const className = "h-3 w-3 shrink-0";
  if (status === "late") return <AlertTriangle className={className} />;
  if (status === "soon") return <CalendarClock className={className} />;
  if (status === "none") return <CalendarOff className={className} />;
  return <CalendarDays className={className} />;
}

export function DueBadge({
  action,
  size = "md",
}: {
  action: LegalActionDTO;
  size?: "sm" | "md";
}) {
  const terminal = TERMINAL.includes(action.stage.key);
  const status = dueStatus(action.dueDate, action.isLate, { terminal });
  const chip = dueChip[status];
  const text = dueLabel(action.dueDate, status, { terminal });
  const date = action.dueDate ? formatDateBR(action.dueDate) : null;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border px-1.5 py-[3px] font-semibold tabular-nums ${
        size === "sm" ? "text-[10px]" : "text-[11px]"
      } ${chip.className}`}
      title={date && date !== text ? `${chip.label}: ${date}` : chip.label}
    >
      <DueIcon status={status} />
      {text}
      <span className="sr-only"> — {chip.label}</span>
    </span>
  );
}

function ResponsibleAvatar({ name }: { name: string | null }) {
  return (
    <span
      aria-hidden
      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${
        name
          ? "bg-primary text-white"
          : "border border-dashed border-gray-300 text-gray-400"
      }`}
    >
      {name ? initials(name) : "?"}
    </span>
  );
}

interface CardBodyProps {
  action: LegalActionDTO;
  stages: readonly LegalActionStageDTO[];
  onMoveTo?: (action: LegalActionDTO, stageId: number) => void;
  handleProps?: HTMLAttributes<HTMLButtonElement>;
  dragging?: boolean;
  overlay?: boolean;
  compact?: boolean;
  /** Sem `actions:EDIT`: sem arraste e sem "Mover para". */
  canEdit?: boolean;
}

const iconButton =
  "inline-flex h-8 w-8 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:h-6 sm:w-6";

function CardMenu({
  action,
  moveTargets,
  onMoveTo,
}: {
  action: LegalActionDTO;
  moveTargets: readonly LegalActionStageDTO[];
  onMoveTo?: (action: LegalActionDTO, stageId: number) => void;
}) {
  return (
    <Menu>
      <MenuButton
        className={iconButton}
        aria-label={`Opções da ação ${action.title}`}
      >
        <MoreHorizontal className="h-4 w-4" />
      </MenuButton>
      <MenuItems
        anchor="bottom end"
        className="z-50 max-h-72 w-60 overflow-y-auto rounded-lg border border-gray-200 bg-white p-1 text-sm shadow-lg [--anchor-gap:4px] focus:outline-none"
      >
        <MenuItem>
          <Link
            href={`/painel/acoes/${action.id}`}
            className="block rounded px-2 py-1.5 text-gray-700 data-[focus]:bg-gray-100"
          >
            Abrir ação
          </Link>
        </MenuItem>
        {onMoveTo && moveTargets.length > 0 && (
          <>
            <MenuSeparator className="my-1 h-px bg-gray-100" />
            <MenuSection>
              <MenuHeading className="px-2 py-1 text-[11px] font-semibold uppercase text-gray-500">
                Mover para
              </MenuHeading>
              {moveTargets.map((stage) => (
                <MenuItem key={stage.id}>
                  <button
                    type="button"
                    onClick={() => onMoveTo(action, stage.id)}
                    className="flex w-full items-start gap-2 rounded px-2 py-1.5 text-left text-gray-700 data-[focus]:bg-gray-100"
                  >
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${stageColorClasses(stage.color).dot}`}
                    />
                    <span className="min-w-0 break-words">{stage.name}</span>
                  </button>
                </MenuItem>
              ))}
            </MenuSection>
          </>
        )}
      </MenuItems>
    </Menu>
  );
}

/** Corpo do card — usado na coluna e no DragOverlay (sem hooks de dnd). */
export function ActionCardBody({
  action,
  stages,
  onMoveTo,
  handleProps,
  dragging,
  overlay,
  compact,
  canEdit = true,
}: CardBodyProps) {
  const terminal = TERMINAL.includes(action.stage.key);
  const status = dueStatus(action.dueDate, action.isLate, { terminal });
  const overdue = status === "late" && !overlay;
  const cardRef = useRef<HTMLElement>(null);
  const [highlight, setHighlight] = useState(false);
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  useEffect(() => {
    const node = cardRef.current;
    if (!overdue || !node || compact) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setHighlight(true);
        observer.disconnect();
      },
      { threshold: 0.55 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [overdue, action.id, compact]);
  const process = action.processNumber ? formatCnj(action.processNumber) : null;
  const moveTargets = stages.filter((stage) => stage.id !== action.stage.id);
  const editable = canEdit && !overlay;
  const pending = action.pendingSuggestions ?? 0;
  const checklistTotal = action.checklist?.length ?? 0;
  const checklistDone =
    action.checklist?.filter((item) => item.completed).length ?? 0;
  const grip = editable && handleProps && (
    <button
      type="button"
      {...handleProps}
      className={`${iconButton} cursor-grab touch-none active:cursor-grabbing`}
      aria-label={`Arrastar ação ${action.title}. Setas esquerda e direita trocam de etapa; Enter solta.`}
    >
      <GripVertical className="h-4 w-4" />
    </button>
  );
  const menu = !overlay && (
    <CardMenu
      action={action}
      moveTargets={moveTargets}
      onMoveTo={editable ? onMoveTo : undefined}
    />
  );
  const frame = `group relative overflow-hidden rounded-lg border bg-white text-left shadow-sm transition-shadow before:absolute before:inset-y-0 before:left-0 before:w-1 ${
    priorityStripe[action.priority] ?? priorityStripe.normal
  } ${
    overlay
      ? "rotate-1 border-primary/40 shadow-lg ring-2 ring-primary/20"
      : overdue
        ? "legis-due-card hover:shadow"
        : "border-gray-200 hover:border-gray-300 hover:shadow"
  } ${highlight ? "legis-due-card--in" : ""} ${dragging ? "opacity-40" : ""}`;
  const label = `${action.clientName} — ${action.title}${
    overdue ? ", prazo vencido" : ""
  }, prioridade ${PRIORITY_LABELS[action.priority] ?? action.priority}`;

  if (compact) {
    return (
      <article
        ref={cardRef}
        data-compact-touch
        className={`${frame} py-1.5 pl-2.5 pr-1`}
        aria-label={label}
      >
        <div className="flex items-center gap-1">
          <Link
            href={`/painel/acoes/${action.id}`}
            className="min-w-0 flex-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            title={`${action.clientName}\n${action.title}`}
          >
            <strong className="block truncate text-xs font-semibold text-gray-900 group-hover:text-primary">
              {action.clientName}
            </strong>
            <span className="block truncate text-[11px] text-gray-600">
              {action.title}
            </span>
          </Link>
          {menu}
          {grip}
        </div>
        <div className="mt-1 flex items-center justify-between gap-1.5">
          <DueBadge action={action} size="sm" />
          <span
            className="flex min-w-0 items-center gap-1 text-[10px] text-gray-600"
            title={`Responsável: ${action.responsibleName ?? "sem responsável"}`}
          >
            <ResponsibleAvatar name={action.responsibleName} />
          </span>
        </div>
      </article>
    );
  }

  return (
    <article
      ref={cardRef}
      data-compact-touch
      className={`${frame} p-2.5 pl-3.5`}
      aria-label={label}
    >
      <div className="flex items-start gap-1">
        <p
          className="min-w-0 flex-1 truncate pt-0.5 text-[10px] font-semibold uppercase tracking-wide text-gray-500"
          title={action.actionType}
        >
          {action.actionType}
        </p>
        {menu}
        {grip}
      </div>

      <Link
        href={`/painel/acoes/${action.id}`}
        className="mt-0.5 block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        title={`${action.clientName}${action.company ? ` · ${action.company}` : ""}\n${action.title}`}
      >
        {/* <strong>: o globals.css força peso 400 em span/div/a. */}
        <strong className="block truncate text-sm font-semibold text-gray-900 group-hover:text-primary">
          {action.clientName}
        </strong>
        <span className="line-clamp-2 text-xs leading-snug text-gray-700">
          {action.title}
        </span>
      </Link>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <DueBadge action={action} />
        {(action.priority === "urgente" || action.priority === "alta") && (
          <span
            className={`inline-flex items-center gap-1 rounded px-1.5 py-[3px] text-[10px] font-bold uppercase tracking-wide ${
              action.priority === "urgente"
                ? "bg-rose-50 text-rose-800"
                : "bg-orange-50 text-orange-800"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${priorityDot[action.priority]}`}
              aria-hidden
            />
            {PRIORITY_LABELS[action.priority]}
          </span>
        )}
        {pending > 0 && (
          <Link
            href={`/painel/atualizacoes?processo=${action.processId}`}
            className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-1.5 py-[3px] text-[10px] font-semibold text-sky-900 hover:bg-sky-100"
            title="Uma comunicação do monitoramento jurídico sugere mudar esta ação de etapa — decida em Atualizações processuais"
          >
            <Inbox className="h-3 w-3 shrink-0" />
            {pending === 1 ? "1 sugestão" : `${pending} sugestões`}
          </Link>
        )}
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-gray-600">
        <span
          className="flex min-w-0 items-center gap-1"
          title={
            action.department
              ? `Departamento: ${action.department.name}`
              : "Sem departamento"
          }
        >
          <Building2 className="h-3 w-3 shrink-0 text-gray-400" />
          <span className="truncate">
            {action.department?.name ?? "Sem departamento"}
          </span>
        </span>
        <span
          className="flex min-w-0 max-w-[55%] items-center gap-1"
          title={`Responsável: ${action.responsibleName ?? "sem responsável"}`}
        >
          <ResponsibleAvatar name={action.responsibleName} />
          <span className="truncate">
            {action.responsibleName ?? "Sem responsável"}
          </span>
        </span>
      </div>

      {!overlay && (
        <>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls={detailsId}
            className="mt-1.5 inline-flex items-center gap-0.5 rounded text-[11px] font-medium text-primary-light hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ChevronDown
              className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`}
            />
            {open ? "Menos detalhes" : "Mais detalhes"}
          </button>
          {open && (
            <dl
              id={detailsId}
              className="mt-1.5 space-y-1 border-t border-gray-100 pt-1.5 text-[11px] text-gray-600"
            >
              {action.processId && (
                <div className="flex items-center gap-1">
                  <dt className="sr-only">Processo</dt>
                  <Scale className="h-3 w-3 shrink-0 text-gray-400" />
                  <dd className="min-w-0">
                    {process ? (
                      <ProcessNumberCopy
                        number={action.processNumber}
                        numberClassName="text-primary-light"
                      />
                    ) : (
                      <Link
                        href={`/painel/processos/${action.processId}`}
                        className="block truncate text-rose-700 hover:underline"
                      >
                        Pré-processo — aguardando protocolo
                      </Link>
                    )}
                  </dd>
                </div>
              )}
              {action.company && (
                <div className="flex gap-1">
                  <dt className="shrink-0 text-gray-400">Empresa:</dt>
                  <dd className="truncate">{action.company}</dd>
                </div>
              )}
              {checklistTotal > 0 && (
                <div className="flex items-center gap-1">
                  <dt className="sr-only">Checklist</dt>
                  <ListChecks className="h-3 w-3 shrink-0 text-gray-400" />
                  <dd>
                    {checklistDone} de {checklistTotal} itens concluídos
                  </dd>
                </div>
              )}
              <div className="flex gap-1">
                <dt className="shrink-0 text-gray-400">Etapa:</dt>
                <dd className="break-words">{action.stage.name}</dd>
              </div>
              <div className="flex gap-1">
                <dt className="shrink-0 text-gray-400">Criada em:</dt>
                <dd>{formatDateBR(action.createdAt)}</dd>
              </div>
            </dl>
          )}
        </>
      )}
    </article>
  );
}

interface ActionKanbanCardProps {
  action: LegalActionDTO;
  stages: readonly LegalActionStageDTO[];
  onMoveTo: (action: LegalActionDTO, stageId: number) => void;
  compact?: boolean;
  canEdit: boolean;
}

function ActionKanbanCardImpl({
  action,
  stages,
  onMoveTo,
  compact,
  canEdit,
}: ActionKanbanCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: actionDragId(action.id),
    data: { type: "action", action },
    disabled: !canEdit,
  });
  return (
    <li ref={setNodeRef} className="list-none">
      <ActionCardBody
        action={action}
        stages={stages}
        onMoveTo={onMoveTo}
        handleProps={{ ...attributes, ...listeners }}
        dragging={isDragging}
        compact={compact}
        canEdit={canEdit}
      />
    </li>
  );
}

/** Memo: arrastar um card não re-renderiza os outros 499. */
export const ActionKanbanCard = memo(ActionKanbanCardImpl);
