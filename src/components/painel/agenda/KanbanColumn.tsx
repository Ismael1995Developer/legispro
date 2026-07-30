"use client";

import { useDroppable } from "@dnd-kit/core";
import { AGENDA_STATUS_LABELS, type AgendaStatus } from "@/lib/agenda/labels";
import type { KanbanCardItem } from "@/lib/agenda/kanban-repository";
import { KanbanCard } from "./KanbanCard";

export function KanbanColumn({
  status,
  items,
}: {
  status: AgendaStatus;
  items: KanbanCardItem[];
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div className="flex w-72 shrink-0 flex-col rounded-xl bg-gray-50 border border-gray-200">
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-gray-200">
        <h3 className="text-sm font-semibold text-gray-700">
          {AGENDA_STATUS_LABELS[status]}
        </h3>
        <span className="text-xs font-medium text-gray-400 bg-white border border-gray-200 rounded-full px-2 py-0.5">
          {items.length}
        </span>
      </div>
      <div
        ref={setNodeRef}
        className={`flex-1 space-y-2 p-2 min-h-[120px] overflow-y-auto rounded-b-xl transition-colors ${
          isOver ? "bg-primary/5" : ""
        }`}
      >
        {items.length === 0 ? (
          <p className="text-xs text-gray-300 text-center py-6">
            Nenhum item aqui.
          </p>
        ) : (
          items.map((item) => (
            <KanbanCard key={`${item.kind}-${item.id}`} item={item} />
          ))
        )}
      </div>
    </div>
  );
}
