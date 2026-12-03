"use client";

/**
 * Agenda — audiências indicadas no texto das comunicações do monitoramento e
 * ainda não registradas. Ficam FORA do calendário até a pessoa conferir:
 * "Conferir e registrar" abre o formulário do processo já preenchido; depois
 * de salva, a audiência entra no calendário, no Dashboard e no Google Agenda.
 *
 * Sem permissão (ver processos e audiências) ou sem nada pendente, não aparece.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ExternalLink, Gavel } from "lucide-react";
import { formatDateBR } from "@/lib/datas";
import { clientDisplayName } from "@/components/painel/identificacao/ProcessIdentity";
import { ProcessNumberCopy } from "@/components/painel/identificacao/ProcessNumberCopy";
import { onDataChanged } from "@/lib/painel-events";
import { hearingPrefillHref } from "@/lib/publicacoes/hearing-candidate-link";
import type { HearingCandidateDTO } from "@/lib/publicacoes/hearing-candidates";

export function AudienciasAConfirmar() {
  const [data, setData] = useState<{
    items: HearingCandidateDTO[];
    total: number;
  } | null>(null);

  const load = useCallback(() => {
    fetch("/api/painel/publicacoes/audiencias?limit=20", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    const off = onDataChanged(load);
    return () => {
      window.removeEventListener("focus", load);
      off();
    };
  }, [load]);

  if (!data || data.total === 0) return null;

  return (
    <section
      aria-label="Audiências a confirmar"
      className="rounded-xl border border-amber-200 bg-amber-50/60 p-4"
    >
      <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold text-amber-900">
        <Gavel className="h-4 w-4" />
        Audiências a confirmar ({data.total})
      </h2>
      <p className="mb-3 text-xs text-amber-900/80">
        Indicadas no texto das comunicações do monitoramento. Só entram na
        agenda depois que alguém confere e registra no processo.
      </p>
      <ul className="divide-y divide-amber-100">
        {data.items.map((c) => (
          <li
            key={c.publicationId}
            className="flex flex-col gap-1 py-2 sm:flex-row sm:items-start sm:justify-between"
          >
            <div className="min-w-0 text-xs text-gray-700">
              <p className="text-sm text-gray-900">
                <span className="font-medium">
                  {formatDateBR(c.date)}
                  {c.time ? ` às ${c.time}` : " (hora não informada)"}
                </span>
                {" · "}
                {c.type ?? "Audiência"}
              </p>
              <p className="flex flex-wrap items-center gap-x-1">
                <span className="font-medium text-gray-800">
                  {clientDisplayName(c.clientName, c.clientAccess)}
                </span>
                {c.processNumber && (
                  <>
                    <span>·</span>
                    <ProcessNumberCopy number={c.processNumber} />
                  </>
                )}
              </p>
              <p className="text-gray-500">
                Comunicação de {formatDateBR(c.source.availableAt)}
                {c.source.tribunal ? ` · ${c.source.tribunal}` : ""}
                {c.source.orgao ? ` · ${c.source.orgao}` : ""}
                {c.source.link && (
                  <a
                    href={c.source.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-2 inline-flex items-center gap-0.5 text-primary-dark hover:underline"
                  >
                    <ExternalLink className="h-3 w-3" /> tribunal
                  </a>
                )}
              </p>
              <p className="line-clamp-2 italic text-gray-600">
                “{c.evidence}”
              </p>
              {c.otherScheduledAt && (
                <p className="mt-0.5 inline-flex items-center gap-1 text-amber-800">
                  <AlertTriangle className="h-3 w-3" />
                  Já há outra audiência agendada neste processo — pode ser
                  redesignação.
                </p>
              )}
            </div>
            <Link
              href={hearingPrefillHref({
                processId: c.processId,
                publicationId: c.publicationId,
                date: c.date,
                time: c.time,
                type: c.type,
              })}
              className="shrink-0 self-start text-xs font-medium text-primary-dark hover:underline"
            >
              Conferir e registrar
            </Link>
          </li>
        ))}
      </ul>
      {data.total > data.items.length && (
        <p className="mt-2 text-xs text-amber-900/80">
          Mostrando {data.items.length} de {data.total}. As demais aparecem na
          ficha de cada processo.
        </p>
      )}
    </section>
  );
}
