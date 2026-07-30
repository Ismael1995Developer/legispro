"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  DndContext,
  type DragEndEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { Loader2 } from "lucide-react";
import { AGENDA_STATUSES, type AgendaStatus } from "@/lib/agenda/labels";
import {
  EMPTY_FILTERS,
  matchesKanbanFilters,
  type AgendaFilterState,
} from "@/lib/agenda/filters";
import type { KanbanCardItem } from "@/lib/agenda/kanban-repository";
import { KanbanColumn } from "./KanbanColumn";
import { AgendaFiltersBar } from "./AgendaFiltersBar";

const VISIBLE_STATUSES: AgendaStatus[] = AGENDA_STATUSES.filter(
  (s) => s !== "CANCELADO",
);

export function KanbanBoard() {
  const [items, setItems] = useState<KanbanCardItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showCancelled, setShowCancelled] = useState(false);
  const [filters, setFilters] = useState<AgendaFilterState>(EMPTY_FILTERS);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setCurrentUserId(d?.user?.id ?? null))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/painel/agenda/kanban", {
        cache: "no-store",
      });
      const d = res.ok ? await res.json() : null;
      setItems(d?.items ?? []);
    } catch {
      setItems([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filteredItems = useMemo(
    () =>
      (items ?? []).filter((it) =>
        matchesKanbanFilters(it, filters, currentUserId),
      ),
    [items, filters, currentUserId],
  );

  const columns = useMemo(() => {
    const statuses = showCancelled ? AGENDA_STATUSES : VISIBLE_STATUSES;
    const map = new Map<AgendaStatus, KanbanCardItem[]>();
    for (const s of statuses) map.set(s, []);
    for (const item of filteredItems) {
      const arr = map.get(item.kanbanStatus);
      if (arr) arr.push(item);
    }
    return map;
  }, [filteredItems, showCancelled]);

  const onDragEnd = async (e: DragEndEvent) => {
    setError(null);
    const { active, over } = e;
    if (!over || !items) return;
    const targetStatus = over.id as AgendaStatus;
    const dragged = active.data.current as KanbanCardItem | undefined;
    if (!dragged || dragged.kanbanStatus === targetStatus) return;

    const previous = items;
    setItems((prev) =>
      (prev ?? []).map((it) =>
        it.kind === dragged.kind && it.id === dragged.id
          ? { ...it, kanbanStatus: targetStatus }
          : it,
      ),
    );

    try {
      const res = await fetch("/api/painel/agenda/kanban", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: dragged.kind,
          id: dragged.id,
          status: targetStatus,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setItems(previous);
        setError(data.error ?? "Não foi possível mover o card.");
      }
    } catch {
      setItems(previous);
      setError("Falha de conexão ao mover o card.");
    }
  };

  if (items === null) {
    return (
      <div className="flex items-center gap-2 text-gray-400 py-20 justify-center">
        <Loader2 className="w-5 h-5 animate-spin" /> Carregando quadro…
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-gray-400">
          Prazos, audiências, agendamentos, perícias e outros itens
          operacionais. Reuniões não aparecem aqui.
        </p>
        <label className="flex items-center gap-1.5 text-xs text-gray-500">
          <input
            type="checkbox"
            checked={showCancelled}
            onChange={(e) => setShowCancelled(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-gray-300 text-primary focus:ring-primary/40"
          />
          Mostrar cancelados
        </label>
      </div>

      <AgendaFiltersBar
        filters={filters}
        onChange={setFilters}
        resultCount={filteredItems.length}
      />

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2">
          {error}
        </div>
      )}

      <DndContext sensors={sensors} onDragEnd={onDragEnd}>
        <div className="flex gap-3 overflow-x-auto pb-2">
          {Array.from(columns.entries()).map(([status, statusItems]) => (
            <KanbanColumn key={status} status={status} items={statusItems} />
          ))}
        </div>
      </DndContext>
    </div>
  );
}
