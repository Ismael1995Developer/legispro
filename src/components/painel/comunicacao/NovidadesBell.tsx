"use client";

/**
 * Novidades da LeadForge no cabeçalho do painel (Bug-033): o que mudou no
 * LegisPro, da mais nova para a mais antiga. Abrir a lista marca como lidas
 * (só para quem abriu). Sem novidade publicada, o botão não aparece.
 */

import { useEffect, useRef, useState } from "react";
import { Sparkles, Wrench } from "lucide-react";
import { maintenanceWindowText } from "@/lib/comunicacao/maintenance-text";
import { useComunicacao } from "./ComunicacaoProvider";
import { AnnouncementLink } from "./PanelAnnouncements";

function when(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat("pt-BR", { dateStyle: "long" }).format(date);
}

export default function NovidadesBell() {
  const { news, unread, markNewsRead, maintenance, acknowledgeMaintenance } =
    useComunicacao();
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    markNewsRead();
    const handleClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        !panelRef.current?.contains(target) &&
        !triggerRef.current?.contains(target)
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
  }, [open, markNewsRead]);

  // Feature-064: as manutenções vigentes também ficam aqui (histórico).
  if (news.length === 0 && maintenance.length === 0) return null;

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-label={unread > 0 ? `Novidades — ${unread} nova(s)` : "Novidades"}
        aria-haspopup="true"
        aria-expanded={open}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg text-legis-mist hover:bg-neutral-white/10 hover:text-neutral-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-secondary"
      >
        <Sparkles className="h-5 w-5" aria-hidden="true" />
        {unread > 0 ? (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-secondary px-1 text-[10px] font-bold leading-none text-legis-navy">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          ref={panelRef}
          role="region"
          aria-label="Novidades"
          className="absolute right-0 z-50 mt-2 max-h-[min(32rem,calc(100vh-6rem))] w-[min(24rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-gray-200 bg-neutral-white shadow-xl"
        >
          {maintenance.length > 0 ? (
            <section aria-label="Manutenções programadas">
              <div className="border-b border-gray-100 bg-secondary/5 px-4 py-3">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-legis-ink">
                  <Wrench
                    className="h-4 w-4 text-secondary-dark"
                    aria-hidden="true"
                  />
                  Manutenções programadas
                </h3>
              </div>
              <ul className="divide-y divide-gray-100 border-b border-gray-100">
                {maintenance.map((item) => (
                  <li key={item.id} className="px-4 py-3">
                    <h4 className="min-w-0 break-words text-sm font-semibold text-legis-ink">
                      {item.title}
                    </h4>
                    {maintenanceWindowText(item.startsAt, item.endsAt) ? (
                      <p className="text-xs font-medium text-legis-ink">
                        {maintenanceWindowText(item.startsAt, item.endsAt)}
                      </p>
                    ) : null}
                    {item.body ? (
                      <p className="mt-1.5 whitespace-pre-line break-words text-sm text-legis-muted">
                        {item.body}
                      </p>
                    ) : null}
                    {item.acknowledged ? (
                      <p className="mt-1.5 text-xs text-legis-muted">
                        Ciência registrada
                      </p>
                    ) : !item.live ? (
                      <p className="mt-1.5 text-xs text-legis-muted">
                        Aviso encerrado
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => acknowledgeMaintenance(item.id)}
                        className="mt-2 inline-flex min-h-[32px] items-center rounded-md border border-legis-navy/20 px-3 text-xs font-semibold text-legis-navy hover:bg-neutral-light focus-visible:outline focus-visible:outline-2 focus-visible:outline-secondary"
                      >
                        Entendi
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {news.length > 0 ? (
            <div className="border-b border-gray-100 px-4 py-3">
              <h3 className="text-sm font-semibold text-legis-ink">
                Novidades
              </h3>
              <p className="text-xs text-legis-muted">
                O que mudou no LegisPro
              </p>
            </div>
          ) : null}
          <ul className="divide-y divide-gray-100">
            {news.map((item) => (
              <li key={item.id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="min-w-0 break-words text-sm font-semibold text-legis-ink">
                    {item.title}
                  </h4>
                  {!item.read ? (
                    <span className="shrink-0 rounded-full bg-secondary/15 px-2 py-0.5 text-[11px] font-semibold text-secondary-dark">
                      Novo
                    </span>
                  ) : null}
                </div>
                {when(item.publishedAt) ? (
                  <p className="text-xs text-legis-muted">
                    {when(item.publishedAt)}
                  </p>
                ) : null}
                <p className="mt-1.5 whitespace-pre-line text-sm text-legis-muted">
                  {item.body}
                </p>
                <AnnouncementLink
                  item={item}
                  className="mt-1.5 inline-block text-sm"
                />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
