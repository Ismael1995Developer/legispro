"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Loader2,
  CalendarClock,
  CalendarDays,
  ExternalLink,
  Gavel,
  MapPin,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  List,
  CalendarRange,
  UserSquare2,
  Video,
  Plus,
} from "lucide-react";
import type { AgendaItem } from "@/lib/agenda/repository";
import { NewEventModal } from "./agenda/NewEventModal";
import { EventDetailModal } from "./agenda/EventDetailModal";

/* --------------------------- Aparência por tipo --------------------------- */

type Kind = AgendaItem["kind"];

const KIND_STYLE: Record<
  Kind,
  { dot: string; chip: string; icon: typeof Gavel; label: string }
> = {
  prazo: {
    dot: "bg-amber-500",
    chip: "bg-amber-100 text-amber-700",
    icon: CalendarClock,
    label: "Prazo",
  },
  audiencia: {
    dot: "bg-purple-500",
    chip: "bg-purple-100 text-purple-700",
    icon: Gavel,
    label: "Audiência",
  },
  agendamento: {
    dot: "bg-emerald-500",
    chip: "bg-emerald-100 text-emerald-700",
    icon: UserSquare2,
    label: "Agendamento",
  },
  google_event: {
    dot: "bg-sky-500",
    chip: "bg-sky-100 text-sky-700",
    icon: CalendarDays,
    label: "Google",
  },
};

const DEADLINE_BADGE: Record<string, { label: string; cls: string }> = {
  vencido: { label: "Vencido", cls: "bg-red-100 text-red-700" },
  urgente: { label: "Urgente", cls: "bg-orange-100 text-orange-700" },
  proximo: { label: "Próximo", cls: "bg-amber-100 text-amber-700" },
  no_prazo: { label: "No prazo", cls: "bg-gray-100 text-gray-600" },
  concluido: { label: "Concluído", cls: "bg-emerald-100 text-emerald-700" },
};

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MONTHS = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

/* ------------------------------- Datas ------------------------------- */

/** Interpreta o ISO como data local (trata "YYYY-MM-DD" sem hora sem drift). */
function toLocalDate(iso: string): Date {
  if (!iso.includes("T")) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, (m ?? 1) - 1, d ?? 1);
  }
  return new Date(iso);
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function isAllDay(iso: string): boolean {
  return !iso.includes("T");
}

function timeOf(iso: string): string {
  if (isAllDay(iso)) return "Dia inteiro";
  return toLocalDate(iso).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function longDay(d: Date): string {
  return d.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
  });
}

/* ------------------------------- Linha ------------------------------- */

function AgendaRow({
  item,
  onOpen,
}: {
  item: AgendaItem;
  onOpen: (item: AgendaItem) => void;
}) {
  const style = KIND_STYLE[item.kind];
  const Icon = style.icon;
  const hasMeet = item.kind === "google_event" && Boolean(item.meetLink);
  const isOnline =
    hasMeet || (item.kind === "agendamento" && item.modality === "online");

  const subtitle =
    item.kind === "google_event"
      ? "Google Agenda"
      : item.kind === "agendamento"
        ? `${item.location ?? "Consulta"}${item.area ? ` · ${item.area}` : ""}`
        : (item.clientName ?? "—");

  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-gray-50"
    >
      <span className={`shrink-0 p-2 rounded-lg ${style.chip}`}>
        <Icon className="w-4 h-4" />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-800 truncate">
          {item.title}
          <span className="text-gray-400 font-normal">
            {" "}
            · {timeOf(item.date)}
          </span>
        </p>
        <p className="text-xs text-gray-400 truncate flex items-center gap-1">
          <span className="truncate">
            {subtitle}
            {item.processNumber ? ` · ${item.processNumber}` : null}
          </span>
          {isOnline && (
            <span className="inline-flex items-center gap-0.5 text-emerald-600">
              · <Video className="w-3 h-3" /> {hasMeet ? "Meet" : "Online"}
            </span>
          )}
          {!isOnline && item.kind !== "agendamento" && item.location ? (
            <span className="inline-flex items-center gap-0.5">
              · <MapPin className="w-3 h-3" /> {item.location}
            </span>
          ) : null}
        </p>
      </div>
      {item.kind === "google_event" ? (
        <span className="shrink-0 inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-sky-50 text-sky-700">
          Google <ExternalLink className="w-3 h-3" />
        </span>
      ) : item.kind === "prazo" && DEADLINE_BADGE[item.status] ? (
        <span
          className={`shrink-0 text-xs font-medium px-2 py-0.5 rounded-full ${DEADLINE_BADGE[item.status].cls}`}
        >
          {DEADLINE_BADGE[item.status].label}
        </span>
      ) : item.kind === "agendamento" ? (
        <span
          className={`shrink-0 text-xs font-medium px-2 py-0.5 rounded-full ${
            item.status === "CONFIRMADO"
              ? "bg-emerald-100 text-emerald-700"
              : "bg-gray-100 text-gray-600"
          }`}
        >
          {item.status === "CONFIRMADO" ? "Confirmado" : "Novo"}
        </span>
      ) : null}
    </button>
  );
}

/* ------------------------------ Calendário ---------------------------- */

function MonthGrid({
  cursor,
  byDay,
  selected,
  onSelect,
}: {
  cursor: { year: number; month: number };
  byDay: Map<string, AgendaItem[]>;
  selected: string;
  onSelect: (key: string) => void;
}) {
  const todayKey = dayKey(new Date());
  const first = new Date(cursor.year, cursor.month, 1);
  const gridStart = new Date(first);
  gridStart.setDate(1 - first.getDay());

  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    return d;
  });

  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
      <div className="grid grid-cols-7 border-b border-gray-100 bg-gray-50">
        {WEEKDAYS.map((w) => (
          <div
            key={w}
            className="px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-gray-400"
          >
            {w}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((d) => {
          const key = dayKey(d);
          const inMonth = d.getMonth() === cursor.month;
          const isToday = key === todayKey;
          const isSelected = key === selected;
          const items = byDay.get(key) ?? [];
          const kinds = Array.from(new Set(items.map((i) => i.kind)));

          return (
            <button
              type="button"
              key={key}
              onClick={() => onSelect(key)}
              className={`min-h-[76px] border-b border-r border-gray-100 p-1.5 text-left transition-colors ${
                inMonth ? "bg-white" : "bg-gray-50/60"
              } ${isSelected ? "ring-2 ring-inset ring-primary/60" : "hover:bg-gray-50"}`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium ${
                    isToday
                      ? "bg-primary text-white"
                      : inMonth
                        ? "text-gray-700"
                        : "text-gray-300"
                  }`}
                >
                  {d.getDate()}
                </span>
                {items.length > 0 && (
                  <span className="text-[10px] font-semibold text-gray-400">
                    {items.length}
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap gap-0.5">
                {kinds.map((k) => (
                  <span
                    key={k}
                    className={`h-1.5 w-1.5 rounded-full ${KIND_STYLE[k].dot}`}
                    title={KIND_STYLE[k].label}
                  />
                ))}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------- View -------------------------------- */

export default function AgendaView() {
  const [items, setItems] = useState<AgendaItem[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [view, setView] = useState<"mes" | "lista">("mes");
  const [newEventOpen, setNewEventOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<AgendaItem | null>(null);
  const now = new Date();
  const [cursor, setCursor] = useState({
    year: now.getFullYear(),
    month: now.getMonth(),
  });
  const [selected, setSelected] = useState(dayKey(now));

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/painel/agenda", { cache: "no-store" });
      const d = res.ok ? await res.json() : null;
      setItems(d?.items ?? []);
    } catch {
      setItems([]);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    // Recarrega ao voltar o foco à aba (mantém a agenda fresca).
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  const byDay = useMemo(() => {
    const map = new Map<string, AgendaItem[]>();
    for (const it of items ?? []) {
      const key = dayKey(toLocalDate(it.date));
      const arr = map.get(key);
      if (arr) arr.push(it);
      else map.set(key, [it]);
    }
    return map;
  }, [items]);

  const selectedItems = byDay.get(selected) ?? [];
  const selectedDate = toLocalDate(selected);

  const goMonth = (delta: number) => {
    setCursor((c) => {
      const d = new Date(c.year, c.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };
  const goToday = () => {
    const t = new Date();
    setCursor({ year: t.getFullYear(), month: t.getMonth() });
    setSelected(dayKey(t));
  };

  if (items === null) {
    return (
      <div className="flex items-center gap-2 text-gray-400 py-20 justify-center">
        <Loader2 className="w-5 h-5 animate-spin" /> Carregando agenda…
      </div>
    );
  }

  // Visão "Lista": agrupada por dia, cronológica (comportamento antigo).
  const groups: { key: string; date: Date; items: AgendaItem[] }[] = [];
  for (const it of items) {
    const d = toLocalDate(it.date);
    const key = dayKey(d);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(it);
    else groups.push({ key, date: d, items: [it] });
  }

  return (
    <div className="space-y-5">
      {/* Cabeçalho + controles */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Agenda</h1>
          <p className="text-sm text-gray-500">
            Prazos, audiências, agendamentos e eventos do Google.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-gray-200 p-0.5">
            <button
              type="button"
              onClick={() => setView("mes")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium ${
                view === "mes"
                  ? "bg-primary text-white"
                  : "text-gray-600 hover:bg-gray-50"
              }`}
            >
              <CalendarRange className="w-4 h-4" /> Mês
            </button>
            <button
              type="button"
              onClick={() => setView("lista")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium ${
                view === "lista"
                  ? "bg-primary text-white"
                  : "text-gray-600 hover:bg-gray-50"
              }`}
            >
              <List className="w-4 h-4" /> Lista
            </button>
          </div>
          <button
            type="button"
            onClick={load}
            disabled={refreshing}
            title="Atualizar"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-60"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Atualizar
          </button>
          <button
            type="button"
            onClick={() => setNewEventOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark transition-colors"
          >
            <Plus className="w-4 h-4" /> Novo evento
          </button>
        </div>
      </div>

      {/* Legenda */}
      <div className="flex flex-wrap gap-3 text-xs text-gray-500">
        {(Object.keys(KIND_STYLE) as Kind[]).map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${KIND_STYLE[k].dot}`} />
            {KIND_STYLE[k].label}
          </span>
        ))}
      </div>

      {view === "mes" ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Calendário */}
          <div className="lg:col-span-2 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-gray-800 capitalize">
                {MONTHS[cursor.month]} {cursor.year}
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => goMonth(-1)}
                  className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50"
                  aria-label="Mês anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={goToday}
                  className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50"
                >
                  Hoje
                </button>
                <button
                  type="button"
                  onClick={() => goMonth(1)}
                  className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50"
                  aria-label="Próximo mês"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
            <MonthGrid
              cursor={cursor}
              byDay={byDay}
              selected={selected}
              onSelect={setSelected}
            />
          </div>

          {/* Dia selecionado */}
          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-gray-800 capitalize">
              {longDay(selectedDate)}
            </h2>
            {selectedItems.length === 0 ? (
              <div className="border border-dashed border-gray-200 rounded-xl p-8 text-center text-sm text-gray-400 flex flex-col items-center gap-2">
                <CalendarClock className="w-6 h-6" />
                Nada neste dia.
                <button
                  type="button"
                  onClick={() => setNewEventOpen(true)}
                  className="mt-1 inline-flex items-center gap-1 text-primary font-medium hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Novo evento
                </button>
              </div>
            ) : (
              <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
                {selectedItems.map((item) => (
                  <AgendaRow
                    key={`${item.kind}-${item.id}`}
                    item={item}
                    onOpen={setDetailItem}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      ) : items.length === 0 ? (
        <div className="border border-dashed border-gray-200 rounded-xl p-10 text-center text-sm text-gray-400 flex flex-col items-center gap-2">
          <CalendarClock className="w-6 h-6" />
          Nenhum prazo, audiência, agendamento ou evento em aberto.
        </div>
      ) : (
        <div className="space-y-6 max-w-3xl">
          {groups.map((group) => (
            <div key={group.key}>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2 capitalize">
                {longDay(group.date)}
              </p>
              <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
                {group.items.map((item) => (
                  <AgendaRow
                    key={`${item.kind}-${item.id}`}
                    item={item}
                    onOpen={setDetailItem}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {newEventOpen && (
        <NewEventModal
          defaultDate={selected}
          onClose={() => setNewEventOpen(false)}
          onCreated={load}
        />
      )}
      {detailItem && (
        <EventDetailModal
          item={detailItem}
          onClose={() => setDetailItem(null)}
        />
      )}
    </div>
  );
}
