"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import type { EntityReminderDTO } from "@/lib/reminders/types";
import { ReminderRow } from "./ReminderRow";

/** Popup consolidado (Épico 15/17): UM modal com todos os lembretes vencidos
 * que ainda não foram mostrados hoje — nunca N popups separados. Fechar
 * marca como "visto" (não resolve) para não reabrir sozinho no mesmo dia;
 * volta a aparecer amanhã se ainda não for concluído (Épico 16). */
export default function ReminderPopup() {
  const [items, setItems] = useState<EntityReminderDTO[] | null>(null);
  const [open, setOpen] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<number>>(new Set());
  const shownIdsRef = useRef<number[]>([]);
  const closedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/painel/lembretes?mode=popup")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { reminders?: EntityReminderDTO[] } | null) => {
        if (cancelled || !data?.reminders?.length) return;
        setItems(data.reminders);
        shownIdsRef.current = data.reminders.map((r) => r.id);
        setOpen(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const markShown = useCallback(() => {
    if (closedRef.current || shownIdsRef.current.length === 0) return;
    closedRef.current = true;
    fetch("/api/painel/lembretes/marcar-visto", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: shownIdsRef.current }),
    }).catch(() => {});
  }, []);

  const close = useCallback(() => {
    markShown();
    setOpen(false);
  }, [markShown]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, close]);

  const withBusy = useCallback(
    async (id: number, action: () => Promise<void>) => {
      setBusyIds((current) => new Set(current).add(id));
      try {
        await action();
      } finally {
        setBusyIds((current) => {
          const next = new Set(current);
          next.delete(id);
          return next;
        });
      }
    },
    [],
  );

  const removeAndMaybeClose = useCallback(
    (id: number) => {
      setItems((current) => {
        const next = current?.filter((item) => item.id !== id) ?? current;
        if (next && next.length === 0) close();
        return next;
      });
    },
    [close],
  );

  const resolve = useCallback(
    (id: number) =>
      withBusy(id, async () => {
        const res = await fetch(`/api/painel/lembretes/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "resolve" }),
        });
        if (res.ok) removeAndMaybeClose(id);
      }),
    [withBusy, removeAndMaybeClose],
  );

  const snooze = useCallback(
    (id: number, snoozedUntil: string) =>
      withBusy(id, async () => {
        const res = await fetch(`/api/painel/lembretes/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "snooze", snoozedUntil }),
        });
        if (res.ok) removeAndMaybeClose(id);
      }),
    [withBusy, removeAndMaybeClose],
  );

  if (!open || !items || items.length === 0) return null;

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto">
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="fixed inset-0 bg-gray-900/50" aria-hidden />
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reminder-popup-title"
          className="relative w-full max-w-lg rounded-xl bg-white shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4">
            <div>
              <h2
                id="reminder-popup-title"
                className="text-base font-bold text-gray-900"
              >
                Você tem {items.length} lembrete{items.length > 1 ? "s" : ""}{" "}
                pendente{items.length > 1 ? "s" : ""}
              </h2>
              <p className="text-xs text-gray-500">
                Conclua, adie ou abra cada item — eles continuam aparecendo até
                serem resolvidos.
              </p>
            </div>
            <button
              type="button"
              onClick={close}
              aria-label="Fechar"
              className="shrink-0 rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <ul className="max-h-[60vh] divide-y divide-gray-100 overflow-y-auto px-5">
            {items.map((item) => (
              <ReminderRow
                key={item.id}
                reminder={item}
                onResolve={resolve}
                onSnooze={snooze}
                busy={busyIds.has(item.id)}
              />
            ))}
          </ul>

          <div className="flex justify-end border-t border-gray-100 px-5 py-3">
            <button
              type="button"
              onClick={close}
              className="rounded-lg px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100"
            >
              Fechar por agora
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
