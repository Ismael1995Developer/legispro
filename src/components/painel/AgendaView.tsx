"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Loader2,
  CalendarClock,
  ExternalLink,
  Gavel,
  MapPin,
} from "lucide-react";
import type { AgendaItem } from "@/lib/agenda/repository";

const DEADLINE_BADGE: Record<string, { label: string; cls: string }> = {
  vencido: { label: "Vencido", cls: "bg-red-100 text-red-700" },
  urgente: { label: "Urgente", cls: "bg-orange-100 text-orange-700" },
  proximo: { label: "Próximo", cls: "bg-amber-100 text-amber-700" },
  no_prazo: { label: "No prazo", cls: "bg-gray-100 text-gray-600" },
  concluido: { label: "Concluído", cls: "bg-emerald-100 text-emerald-700" },
};

function dateKey(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
  });
}

function timeOf(iso: string): string {
  if (!iso.includes("T")) return "Dia inteiro";
  return new Date(iso).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function iconClass(item: AgendaItem): string {
  if (item.kind === "audiencia") return "bg-purple-100 text-purple-700";
  if (item.kind === "google_event") return "bg-sky-100 text-sky-700";
  return "bg-amber-100 text-amber-700";
}

function AgendaRow({ item }: { item: AgendaItem }) {
  const content = (
    <>
      <span className={`shrink-0 p-2 rounded-lg ${iconClass(item)}`}>
        {item.kind === "audiencia" ? (
          <Gavel className="w-4 h-4" />
        ) : (
          <CalendarClock className="w-4 h-4" />
        )}
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-800 truncate">
          {item.title}
          {item.kind !== "prazo" && (
            <span className="text-gray-400 font-normal">
              {" "}
              · {timeOf(item.date)}
            </span>
          )}
        </p>
        <p className="text-xs text-gray-400 truncate">
          {item.kind === "google_event"
            ? "Google Agenda"
            : (item.clientName ?? "—")}
          {item.processNumber ? ` · ${item.processNumber}` : null}
          {item.location ? (
            <span className="inline-flex items-center gap-0.5">
              {" "}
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
      ) : null}
    </>
  );

  if (item.kind === "google_event") {
    if (item.htmlLink) {
      return (
        <a
          href={item.htmlLink}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50"
        >
          {content}
        </a>
      );
    }

    return <div className="flex items-center gap-3 px-4 py-3">{content}</div>;
  }

  return (
    <Link
      href={`/painel/processos/${item.processId}`}
      className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50"
    >
      {content}
    </Link>
  );
}

export default function AgendaView() {
  const [items, setItems] = useState<AgendaItem[] | null>(null);

  useEffect(() => {
    fetch("/api/painel/agenda")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setItems(d?.items ?? []))
      .catch(() => setItems([]));
  }, []);

  if (items === null) {
    return (
      <div className="flex items-center gap-2 text-gray-400 py-20 justify-center">
        <Loader2 className="w-5 h-5 animate-spin" /> Carregando agenda…
      </div>
    );
  }

  const groups: { key: string; items: AgendaItem[] }[] = [];
  for (const it of items) {
    const key = dateKey(it.date);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(it);
    else groups.push({ key, items: [it] });
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">Agenda</h1>
        <p className="text-sm text-gray-500">
          Prazos, audiências e eventos do Google, em ordem cronológica.
        </p>
      </div>

      {items.length === 0 ? (
        <div className="border border-dashed border-gray-200 rounded-xl p-10 text-center text-sm text-gray-400 flex flex-col items-center gap-2">
          <CalendarClock className="w-6 h-6" />
          Nenhum prazo, audiência ou evento em aberto.
        </div>
      ) : (
        groups.map((group) => (
          <div key={group.key}>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2 capitalize">
              {group.key}
            </p>
            <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
              {group.items.map((item) => (
                <AgendaRow key={`${item.kind}-${item.id}`} item={item} />
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
