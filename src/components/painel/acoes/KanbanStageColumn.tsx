"use client";

import { memo, type HTMLAttributes } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Menu,
  MenuButton,
  MenuItem,
  MenuItems,
  MenuSeparator,
} from "@headlessui/react";
import {
  ArrowLeft,
  ArrowRight,
  GripVertical,
  Lock,
  MoreHorizontal,
  Pencil,
  Trash2,
} from "lucide-react";
import type { LegalActionDTO, LegalActionStageDTO } from "@/lib/acoes/types";
import { ActionKanbanCard } from "./ActionKanbanCard";
import { stageDragId } from "./kanban-utils";
import { stageColorClasses } from "./stage-colors";

export interface StageMenuHandlers {
  onEdit: (stage: LegalActionStageDTO) => void;
  onShift: (stage: LegalActionStageDTO, delta: -1 | 1) => void;
  onDelete: (stage: LegalActionStageDTO) => void;
}

interface HeaderProps {
  stage: LegalActionStageDTO;
  /** Total REAL da etapa (servidor), não só os cards carregados. */
  count: number;
  /** Cards carregados no quadro; menor que `count` quando o quadro corta. */
  loaded?: number;
  index: number;
  total: number;
  canManage: boolean;
  handlers?: StageMenuHandlers;
  handleProps?: HTMLAttributes<HTMLButtonElement>;
  handleRef?: (element: HTMLElement | null) => void;
}

const itemClass =
  "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-gray-700 data-[focus]:bg-gray-100 data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40";

export function StageColumnHeader({
  stage,
  count,
  loaded = count,
  index,
  total,
  canManage,
  handlers,
  handleProps,
  handleRef,
}: HeaderProps) {
  const color = stageColorClasses(stage.color);
  return (
    <div
      data-compact-touch
      className="flex shrink-0 items-start gap-1 rounded-t-xl border-b border-gray-200/80 bg-gray-50 px-2 pb-2 pt-2"
    >
      {canManage && handleProps && (
        <button
          type="button"
          ref={handleRef}
          {...handleProps}
          className="inline-flex h-8 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded text-gray-400 hover:bg-gray-200/70 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:cursor-grabbing sm:h-6 sm:w-6"
          aria-label={`Reordenar etapa ${stage.name}. Setas esquerda e direita movem; Enter solta.`}
        >
          <GripVertical className="h-4 w-4" />
        </button>
      )}
      <span
        className={`mt-[7px] h-2.5 w-2.5 shrink-0 rounded-full sm:mt-1 ${color.dot}`}
        aria-hidden
      />
      {/* Nome completo: quebra em até duas linhas (antes cortava em uma,
          em caixa alta). O resto fica no `title` e no rótulo da coluna. */}
      <h2
        className="line-clamp-2 min-w-0 flex-1 break-words text-[13px] font-semibold leading-snug text-gray-800"
        title={stage.name}
      >
        {stage.name}
      </h2>
      <span
        className="mt-px shrink-0 rounded-full border border-gray-200 bg-white px-2 py-0.5 text-[11px] font-semibold tabular-nums text-gray-700"
        aria-label={
          loaded < count
            ? `${loaded} de ${count} ações exibidas`
            : `${count} ${count === 1 ? "ação" : "ações"}`
        }
        title={
          loaded < count
            ? `${loaded} de ${count} exibidas no quadro`
            : undefined
        }
      >
        {loaded < count ? `${loaded}/${count}` : count}
      </span>
      {stage.protected && (
        <Lock
          className="mt-1 h-3 w-3 shrink-0 text-gray-400"
          aria-label="Etapa usada pelas regras do sistema"
        />
      )}
      {canManage && handlers && (
        <Menu>
          <MenuButton
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-gray-400 hover:bg-gray-200/70 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:h-6 sm:w-6"
            aria-label={`Configurar etapa ${stage.name}`}
          >
            <MoreHorizontal className="h-4 w-4" />
          </MenuButton>
          <MenuItems
            anchor="bottom end"
            className="z-50 w-52 rounded-lg border border-gray-200 bg-white p-1 text-sm shadow-lg [--anchor-gap:4px] focus:outline-none"
          >
            <MenuItem>
              <button
                type="button"
                className={itemClass}
                onClick={() => handlers.onEdit(stage)}
              >
                <Pencil className="h-3.5 w-3.5" /> Renomear / alterar cor
              </button>
            </MenuItem>
            <MenuItem disabled={index === 0}>
              <button
                type="button"
                className={itemClass}
                onClick={() => handlers.onShift(stage, -1)}
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Mover para a esquerda
              </button>
            </MenuItem>
            <MenuItem disabled={index === total - 1}>
              <button
                type="button"
                className={itemClass}
                onClick={() => handlers.onShift(stage, 1)}
              >
                <ArrowRight className="h-3.5 w-3.5" /> Mover para a direita
              </button>
            </MenuItem>
            <MenuSeparator className="my-1 h-px bg-gray-100" />
            <MenuItem disabled={stage.protected}>
              <button
                type="button"
                className={itemClass}
                onClick={() => handlers.onDelete(stage)}
                title={
                  stage.protected
                    ? "Etapa usada pelas regras do sistema — não pode ser excluída"
                    : undefined
                }
              >
                <Trash2 className="h-3.5 w-3.5" /> Excluir etapa
              </button>
            </MenuItem>
          </MenuItems>
        </Menu>
      )}
    </div>
  );
}

interface ColumnProps {
  stage: LegalActionStageDTO;
  actions: LegalActionDTO[];
  /** Total real da etapa; padrão = cards carregados. */
  total?: number;
  compact?: boolean;
  canEdit: boolean;
  /** "Ver na lista" quando a etapa tem mais ações do que o quadro carregou. */
  onShowAll?: (stage: LegalActionStageDTO) => void;
  stages: readonly LegalActionStageDTO[];
  index: number;
  canManage: boolean;
  handlers: StageMenuHandlers;
  onMoveTo: (action: LegalActionDTO, stageId: number) => void;
  onChangeDue?: (action: LegalActionDTO, dateKey: string) => void;
  onComplete?: (action: LegalActionDTO) => void;
  /** Um card está sendo arrastado (mostra a coluna como alvo). */
  cardDragging: boolean;
}

/** Largura fixa; altura = a do quadro. Cabeçalho fora da área rolável, então
 * fica sempre visível; só a lista de cards rola. A coluna usa
 * `[flex-direction:column]`, nunca `flex-col`: o globals.css força
 * `height:auto !important` em `.flex.flex-col` e a coluna cresceria. */
export const COLUMN_WIDTH = "w-[min(86vw,19rem)]";
export const COMPACT_COLUMN_WIDTH = "w-[min(80vw,15.5rem)]";

function KanbanStageColumnImpl({
  stage,
  actions,
  total = actions.length,
  compact,
  canEdit,
  onShowAll,
  stages,
  index,
  canManage,
  handlers,
  onMoveTo,
  onChangeDue,
  onComplete,
  cardDragging,
}: ColumnProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
    isOver,
    active,
  } = useSortable({
    id: stageDragId(stage.id),
    data: { type: "stage", stage },
    disabled: { draggable: !canManage, droppable: false },
  });
  const cardOver = isOver && active?.data.current?.type === "action";
  const color = stageColorClasses(stage.color);

  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`flex h-full min-h-0 ${compact ? COMPACT_COLUMN_WIDTH : COLUMN_WIDTH} shrink-0 rounded-xl border border-t-4 border-gray-200/80 [flex-direction:column] bg-gray-100/70 ${color.bar} ${
        isDragging ? "opacity-40" : ""
      } ${cardOver ? "ring-2 ring-primary/40" : cardDragging ? "ring-1 ring-gray-200" : ""}`}
      aria-label={`Etapa ${stage.name}, ${total} ${total === 1 ? "ação" : "ações"}`}
    >
      <StageColumnHeader
        stage={stage}
        count={total}
        loaded={actions.length}
        index={index}
        total={stages.length}
        canManage={canManage}
        handlers={handlers}
        handleProps={{ ...attributes, ...listeners }}
        handleRef={setActivatorNodeRef}
      />
      {/* Só a lista rola: o cabeçalho da etapa fica sempre visível. */}
      <ul
        className={`relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2 pt-2 ${
          compact ? "space-y-1.5" : "space-y-2"
        }`}
      >
        {actions.map((action) => (
          <ActionKanbanCard
            key={action.id}
            action={action}
            stages={stages}
            onMoveTo={onMoveTo}
            onChangeDue={onChangeDue}
            onComplete={onComplete}
            compact={compact}
            canEdit={canEdit}
          />
        ))}
        {actions.length === 0 && (
          <li className="list-none rounded-lg border border-dashed border-gray-300 p-4 text-center text-xs text-gray-500">
            {cardDragging
              ? "Solte a ação aqui"
              : total > 0
                ? "Ações desta etapa fora do limite do quadro"
                : "Nenhuma ação nesta etapa"}
          </li>
        )}
        {total > actions.length && onShowAll && (
          <li className="list-none">
            <button
              type="button"
              onClick={() => onShowAll(stage)}
              className="w-full rounded-lg border border-dashed border-primary/30 bg-white px-2 py-2 text-xs font-medium text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Mais {total - actions.length} nesta etapa · ver na lista
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}

export const KanbanStageColumn = memo(KanbanStageColumnImpl);
