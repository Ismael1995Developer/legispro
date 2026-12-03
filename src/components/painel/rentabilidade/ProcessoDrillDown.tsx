"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Loader2, X } from "lucide-react";
import { formatBRL } from "@/lib/financeiro/labels";
import { formatCnj } from "@/lib/processos/cnj";
import { ProcessNumberCopy } from "@/components/painel/identificacao/ProcessNumberCopy";
import { AREA_LABELS } from "@/lib/processos/labels";
import type { ProcessProfitabilityDetail } from "@/lib/rentabilidade/types";
import { formatPercentOrNA } from "./format";

export default function ProcessoDrillDown({
  processId,
  query,
  onClose,
}: {
  processId: number;
  query: string;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<ProcessProfitabilityDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/painel/rentabilidade/processos/${processId}?${query}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) setDetail(data?.process ?? null);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [processId, query]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-10">
      <div className="w-full max-w-2xl rounded-xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-gray-100 px-5 py-4">
          <div>
            <h2
              className={`text-lg font-bold ${detail?.processNumber ? "text-gray-900" : "text-rose-600"}`}
            >
              {detail
                ? detail.processNumber
                  ? formatCnj(detail.processNumber)
                  : "Aguardando protocolo"
                : "Carregando…"}
            </h2>
            {detail?.processNumber && (
              <ProcessNumberCopy number={detail.processNumber} iconOnly />
            )}
            {detail && (
              <Link
                href={`/painel/processos/${detail.processId}`}
                className="inline-flex items-center gap-1 text-xs text-primary-dark hover:underline"
              >
                Ver ficha do processo <ExternalLink className="h-3 w-3" />
              </Link>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading || !detail ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-gray-400">
            <Loader2 className="h-5 w-5 animate-spin" /> Carregando…
          </div>
        ) : (
          <div className="space-y-4 px-5 py-4">
            <p className="text-sm text-gray-500">
              {detail.clientName} · {AREA_LABELS[detail.area] ?? detail.area}
              {detail.responsibleName ? ` · ${detail.responsibleName}` : ""}
            </p>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Stat
                label="Valor da causa"
                value={detail.claimValue ? formatBRL(detail.claimValue) : "—"}
              />
              <Stat
                label="Valor de acordos"
                value={formatBRL(detail.agreementsValue)}
              />
              <Stat
                label="Cliente recebeu"
                value={formatBRL(detail.clientReceived)}
                note="Informativo — não é receita do escritório"
              />
              <Stat
                label="Honorários previstos"
                value={formatBRL(detail.honorariosPrevisto)}
              />
              <Stat
                label="Honorários recebidos"
                value={formatBRL(detail.honorarios)}
                tone="emerald"
              />
              <Stat
                label="Sucumbência prevista"
                value={formatBRL(detail.sucumbenciaPrevisto)}
              />
              <Stat
                label="Sucumbência recebida"
                value={formatBRL(detail.sucumbencia)}
                tone="emerald"
              />
              <Stat label="Despesas" value={formatBRL(detail.despesas)} />
              <Stat
                label="Resultado"
                value={formatBRL(detail.resultado)}
                tone={detail.resultado >= 0 ? "emerald" : "danger"}
              />
              <Stat label="Margem" value={formatPercentOrNA(detail.margem)} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  note,
  tone = "default",
}: {
  label: string;
  value: string;
  note?: string;
  tone?: "default" | "emerald" | "danger";
}) {
  return (
    <div className="rounded-lg bg-gray-50 p-3">
      <p className="text-xs text-gray-400">{label}</p>
      <p
        className={`mt-0.5 text-sm font-semibold ${
          tone === "emerald"
            ? "text-emerald-700"
            : tone === "danger"
              ? "text-danger"
              : "text-gray-900"
        }`}
      >
        {value}
      </p>
      {note && <p className="mt-0.5 text-[11px] text-gray-400">{note}</p>}
    </div>
  );
}
