"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Loader2,
} from "lucide-react";
import type { Publicacao } from "@/lib/djen/client";
import { FONTE_PUBLICACOES_JUDICIAIS, TERMOS } from "@/lib/ui/termos-juridicos";

const KIND_LABELS: Record<Publicacao["contentKind"], string> = {
  PUBLICACAO: "Publicação",
  INTIMACAO: "Intimação",
  MOVIMENTACAO: "Movimentação processual",
};

function sourceBadge(publication: Publicacao) {
  return publication.originType === "TRIBUNAL"
    ? publication.originLabel
    : "Origem não identificada";
}

export default function AtualizacoesProcessuais({
  compact = true,
}: {
  compact?: boolean;
}) {
  const [publications, setPublications] = useState<Publicacao[] | null>(null);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [visible, setVisible] = useState(compact ? 5 : 15);

  useEffect(() => {
    fetch(`/api/painel/publicacoes?limit=${compact ? 5 : 50}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((result) => setPublications(result?.publicacoes ?? []))
      .catch(() => setPublications([]));
  }, [compact]);

  const items = useMemo(
    () => publications?.slice(0, visible) ?? [],
    [publications, visible],
  );

  function toggle(id: number) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-gray-900">
            {TERMOS.publicacoes}
          </h2>
          <p className="mt-0.5 text-xs text-gray-500">
            Comunicações encontradas pela consulta por OAB, incluída no seu
            plano.
          </p>
          <p className="mt-0.5 text-[11px] text-gray-500">
            Fonte: {FONTE_PUBLICACOES_JUDICIAIS}.
          </p>
        </div>
        {compact && (
          <Link
            href="/painel/atualizacoes"
            className="text-sm font-medium text-primary-dark hover:underline"
          >
            Ver todas as atualizações
          </Link>
        )}
      </div>

      {publications === null ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-gray-400">
          <Loader2 className="h-4 w-4 animate-spin" />{" "}
          {TERMOS.consultandoPublicacoes}
        </div>
      ) : publications.length === 0 ? (
        <div className="py-10 text-center">
          <FileText className="mx-auto mb-2 h-6 w-6 text-gray-300" />
          <p className="text-sm text-gray-400">
            Nenhuma publicação encontrada para a OAB configurada.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-gray-100">
          {items.map((publication) => {
            const isExpanded = expanded.has(publication.id);
            return (
              <li key={publication.id} className="px-4 py-3">
                <div className="flex items-start gap-3">
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-violet-700">
                        {KIND_LABELS[publication.contentKind]}
                      </span>
                      <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-blue-700">
                        Consulta por OAB
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${publication.originType === "TRIBUNAL" ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-600"}`}
                      >
                        {sourceBadge(publication)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-medium text-gray-800">
                      {publication.tipo}
                      <span className="font-normal text-gray-400">
                        {publication.processo
                          ? ` · ${publication.processo}`
                          : ""}
                      </span>
                    </p>
                    <p className="text-xs text-gray-400">
                      {publication.originLabel}
                      {publication.orgao ? ` · ${publication.orgao}` : ""}
                      {publication.dateLabel
                        ? ` · ${publication.dateLabel}`
                        : ""}
                    </p>
                    {publication.text && (
                      <p
                        className={`mt-1 text-xs leading-5 text-gray-600 ${isExpanded ? "whitespace-pre-wrap" : "line-clamp-2"}`}
                      >
                        {publication.text}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                      {publication.text && (
                        <button
                          type="button"
                          onClick={() => toggle(publication.id)}
                          className="inline-flex items-center gap-1 font-medium text-primary-dark hover:underline"
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                          {isExpanded ? "Ocultar detalhes" : "Ver detalhes"}
                        </button>
                      )}
                      {publication.processId && (
                        <Link
                          href={`/painel/processos/${publication.processId}`}
                          className="font-medium text-primary-dark hover:underline"
                        >
                          Abrir processo
                        </Link>
                      )}
                      {publication.link && (
                        <a
                          href={publication.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-gray-500 hover:text-primary"
                        >
                          Fonte externa <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!compact && publications && visible < publications.length && (
        <div className="border-t border-gray-100 p-3 text-center">
          <button
            type="button"
            onClick={() => setVisible((value) => value + 15)}
            className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Carregar mais
          </button>
        </div>
      )}
    </section>
  );
}
