"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Loader2 } from "lucide-react";
import type { EntityReminderDTO, ReminderCounts } from "@/lib/reminders/types";
import { ReminderRow } from "./ReminderRow";

const COUNT_POLL_MS = 5 * 60 * 1000;

export default function ReminderBell() {
  const [counts, setCounts] = useState<ReminderCounts | null>(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<EntityReminderDTO[] | null>(null);
  const [loadingItems, setLoadingItems] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<number>>(new Set());
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const loadCounts = useCallback(async () => {
    try {
      const res = await fetch("/api/painel/lembretes?mode=count");
      if (res.ok) setCounts(await res.json());
    } catch {
      // Silencioso: o sino simplesmente fica sem badge até a próxima tentativa.
    }
  }, []);

  useEffect(() => {
    loadCounts();
    const interval = setInterval(loadCounts, COUNT_POLL_MS);
    return () => clearInterval(interval);
  }, [loadCounts]);

  const loadItems = useCallback(async () => {
    setLoadingItems(true);
    try {
      const res = await fetch("/api/painel/lembretes?mode=mine");
      if (res.ok) setItems((await res.json()).reminders);
    } finally {
      setLoadingItems(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    loadItems();
    const handleClick = (event: MouseEvent) => {
      if (
        panelRef.current &&
        !panelRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open, loadItems]);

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

  const resolve = useCallback(
    (id: number) =>
      withBusy(id, async () => {
        const res = await fetch(`/api/painel/lembretes/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "resolve" }),
        });
        if (res.ok) {
          setItems(
            (current) => current?.filter((item) => item.id !== id) ?? current,
          );
          loadCounts();
        }
      }),
    [withBusy, loadCounts],
  );

  const snooze = useCallback(
    (id: number, snoozedUntil: string) =>
      withBusy(id, async () => {
        const res = await fetch(`/api/painel/lembretes/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "snooze", snoozedUntil }),
        });
        if (res.ok) {
          setItems(
            (current) => current?.filter((item) => item.id !== id) ?? current,
          );
          loadCounts();
        }
      }),
    [withBusy, loadCounts],
  );

  const overdueItems = items?.filter((item) => item.isOverdue) ?? [];
  const upcomingItems = items?.filter((item) => !item.isOverdue) ?? [];
  const badgeCount = counts?.overdue ?? 0;

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-label={
          badgeCount > 0 ? `Lembretes — ${badgeCount} vencido(s)` : "Lembretes"
        }
        aria-haspopup="true"
        aria-expanded={open}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg text-legis-mist hover:bg-white/10 hover:text-neutral-white"
      >
        <Bell className="h-5 w-5" />
        {badgeCount > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold leading-none text-white">
            {badgeCount > 99 ? "99+" : badgeCount}
          </span>
        )}
      </button>

      {open && (
        <div
          ref={panelRef}
          role="region"
          aria-label="Lembretes"
          className="absolute right-0 z-50 mt-2 max-h-[min(32rem,calc(100vh-6rem))] w-[min(24rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <h3 className="text-sm font-semibold text-gray-900">Lembretes</h3>
            {counts && (
              <span className="text-xs text-gray-500">
                {counts.overdue} vencido(s) · {counts.upcoming} próximo(s)
              </span>
            )}
          </div>

          {loadingItems ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-gray-400">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
            </div>
          ) : items && items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-gray-400">
              Nenhum lembrete pendente.
            </p>
          ) : (
            <>
              {overdueItems.length > 0 && (
                <div className="px-4 pt-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-danger">
                    Atrasados
                  </h4>
                  <ul className="divide-y divide-gray-100">
                    {overdueItems.map((item) => (
                      <ReminderRow
                        key={item.id}
                        reminder={item}
                        onResolve={resolve}
                        onSnooze={snooze}
                        busy={busyIds.has(item.id)}
                      />
                    ))}
                  </ul>
                </div>
              )}
              {upcomingItems.length > 0 && (
                <div className="px-4 pt-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                    Próximos
                  </h4>
                  <ul className="divide-y divide-gray-100">
                    {upcomingItems.map((item) => (
                      <ReminderRow
                        key={item.id}
                        reminder={item}
                        onResolve={resolve}
                        onSnooze={snooze}
                        busy={busyIds.has(item.id)}
                      />
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          <div className="border-t border-gray-100 px-4 py-2.5">
            <Link
              href="/painel/lembretes"
              onClick={() => setOpen(false)}
              className="block text-center text-xs font-medium text-primary hover:underline"
            >
              Ver central de lembretes
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
