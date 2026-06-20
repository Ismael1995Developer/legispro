"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, CalendarClock, Gavel, MapPin } from "lucide-react";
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
  return new Date(iso).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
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

  // Agrupa por dia (preservando a ordem cronológica já vinda do servidor)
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
          Prazos e audiências consolidados, em ordem cronológica.
        </p>
      </div>

      {items.length === 0 ? (
        <div className="border border-dashed border-gray-200 rounded-xl p-10 text-center text-sm text-gray-400 flex flex-col items-center gap-2">
          <CalendarClock className="w-6 h-6" />
          Nenhum prazo ou audiência em aberto.
        </div>
      ) : (
        groups.map((g) => (
          <div key={g.key}>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2 capitalize">
              {g.key}
            </p>
            <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
              {g.items.map((it) => (
                <Link
                  key={`${it.kind}-${it.id}`}
                  href={`/painel/processos/${it.processId}`}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50"
                >
                  <span
                    className={`shrink-0 p-2 rounded-lg ${
                      it.kind === "audiencia"
                        ? "bg-purple-100 text-purple-700"
                        : "bg-amber-100 text-amber-700"
                    }`}
                  >
                    {it.kind === "audiencia" ? (
                      <Gavel className="w-4 h-4" />
                    ) : (
                      <CalendarClock className="w-4 h-4" />
                    )}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate">
                      {it.title}
                      {it.kind === "audiencia" && (
                        <span className="text-gray-400 font-normal">
                          {" "}
                          · {timeOf(it.date)}
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-gray-400 truncate">
                      {it.clientName ?? "—"} · {it.processNumber}
                      {it.location ? (
                        <span className="inline-flex items-center gap-0.5">
                          {" "}
                          · <MapPin className="w-3 h-3" /> {it.location}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  {it.kind === "prazo" && DEADLINE_BADGE[it.status] && (
                    <span
                      className={`shrink-0 text-xs font-medium px-2 py-0.5 rounded-full ${DEADLINE_BADGE[it.status].cls}`}
                    >
                      {DEADLINE_BADGE[it.status].label}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
