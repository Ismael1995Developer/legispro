"use client";

/**
 * Aviso de manutenção programada (Feature-064). Só informativo: discreto,
 * no canto, sem fundo escuro e sem tirar o foco de quem está digitando.
 * Nada bloqueia o painel.
 *
 * - Aparece uma vez: ao ser exibido (com a aba visível) grava "visto", e não
 *   volta sozinho ao atualizar, trocar de tela ou entrar de novo.
 * - "Entendi", o X ou Esc (com o foco no aviso) gravam a ciência e o fecham.
 *   O Esc é local para não fechar o aviso junto com um modal de formulário.
 * - Texto sempre como texto (sem HTML).
 */

import { useEffect, useId, useRef } from "react";
import { CalendarClock, Wrench, X } from "lucide-react";
import { maintenanceWindowText } from "@/lib/comunicacao/maintenance-text";
import { useComunicacao, type PanelMaintenance } from "./ComunicacaoProvider";

export function MaintenanceNotice() {
  const { maintenancePopup, markMaintenanceSeen, acknowledgeMaintenance } =
    useComunicacao();
  const marked = useRef<string | null>(null);

  const id = maintenancePopup?.id ?? null;
  useEffect(() => {
    if (!id || marked.current === id) return;
    const mark = () => {
      if (document.visibilityState !== "visible" || marked.current === id) {
        return;
      }
      marked.current = id;
      markMaintenanceSeen(id);
    };
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => document.removeEventListener("visibilitychange", mark);
  }, [id, markMaintenanceSeen]);

  if (!maintenancePopup) return null;
  return (
    <MaintenanceNoticeCard
      item={maintenancePopup}
      onClose={() => acknowledgeMaintenance(maintenancePopup.id)}
    />
  );
}

/** O cartão em si, sem estado (testável sem DOM). */
export function MaintenanceNoticeCard({
  item,
  onClose,
}: {
  item: PanelMaintenance;
  onClose: () => void;
}) {
  const titleId = useId();
  const bodyId = useId();
  const when = maintenanceWindowText(item.startsAt, item.endsAt);
  const close = onClose;

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      data-testid="aviso-manutencao"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          close();
        }
      }}
      // Celular: faixa na base. Desktop: canto superior direito, abaixo do
      // cabeçalho (a barra lateral fica à esquerda e o cartão de anúncio no
      // canto inferior direito).
      className="fixed inset-x-3 bottom-3 z-[45] max-h-[70vh] overflow-y-auto rounded-xl border border-secondary/50 bg-neutral-white shadow-xl sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-20 sm:w-[24rem]"
    >
      <div className="h-1 bg-secondary" aria-hidden="true" />
      <div className="p-4">
        <div className="flex items-start gap-3">
          <span
            className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary/15 text-secondary-dark"
            aria-hidden="true"
          >
            <Wrench className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-secondary-dark">
              Manutenção programada
            </p>
            <h2
              id={titleId}
              className="mt-0.5 break-words text-base font-bold text-legis-ink"
            >
              {item.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Fechar aviso de manutenção"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-legis-muted hover:bg-neutral-light hover:text-legis-navy focus-visible:outline focus-visible:outline-2 focus-visible:outline-secondary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div id={bodyId} className="mt-3 space-y-2 pl-11">
          {when ? (
            <p className="flex items-start gap-1.5 text-sm font-medium text-legis-ink">
              <CalendarClock
                className="mt-0.5 h-4 w-4 shrink-0 text-legis-muted"
                aria-hidden="true"
              />
              <span>{when}</span>
            </p>
          ) : null}
          {item.body ? (
            <p className="whitespace-pre-line break-words text-sm text-legis-muted">
              {item.body}
            </p>
          ) : null}
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={close}
            className="inline-flex min-h-[40px] items-center rounded-lg bg-legis-navy px-4 py-2 text-sm font-semibold text-neutral-white hover:bg-legis-navy-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
          >
            Entendi
          </button>
        </div>
      </div>
    </aside>
  );
}
