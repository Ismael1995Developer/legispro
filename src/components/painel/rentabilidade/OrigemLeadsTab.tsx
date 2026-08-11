"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { formatBRL } from "@/lib/financeiro/labels";
import { MARKETING_CHANNEL_LABELS } from "@/lib/marketing/channels";
import type {
  AcquisitionFunnelStep,
  LeadSourceRow,
} from "@/lib/rentabilidade/types";
import { formatBRLOrNA, formatPercentOrNA } from "./format";

export default function OrigemLeadsTab({ query }: { query: string }) {
  const [sources, setSources] = useState<LeadSourceRow[]>([]);
  const [funnel, setFunnel] = useState<AcquisitionFunnelStep[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/painel/rentabilidade/origem-leads?${query}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        setSources(data?.sources ?? []);
        setFunnel(data?.funnel ?? []);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [query]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-gray-400">
        <Loader2 className="h-5 w-5 animate-spin" /> Carregando…
      </div>
    );
  }

  const maxCount = Math.max(1, ...funnel.map((f) => f.count));

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-gray-200 bg-white p-4">
        <h3 className="mb-4 text-sm font-semibold text-gray-900">
          Funil de aquisição
        </h3>
        {funnel.every((f) => f.count === 0) ? (
          <p className="py-6 text-center text-sm text-gray-400">
            Sem leads neste período.
          </p>
        ) : (
          <div className="space-y-3">
            {funnel.map((step, i) => (
              <div key={step.label}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium text-gray-700">
                    {step.label}
                  </span>
                  <span className="text-gray-500">
                    {step.count}
                    {step.conversionFromPrevious !== null && i > 0 && (
                      <span className="ml-2 text-xs text-gray-400">
                        ({step.conversionFromPrevious.toFixed(1)}% do anterior)
                      </span>
                    )}
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-gray-100">
                  <div
                    className="h-full rounded-full bg-brand-primary"
                    style={{ width: `${(step.count / maxCount) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-4 py-3">
          <h3 className="text-sm font-semibold text-gray-900">
            Origem dos leads
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-[1000px] w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                {[
                  "Origem",
                  "Leads",
                  "Quentes",
                  "Mornos",
                  "Frios",
                  "Clientes",
                  "Contratos",
                  "Conversão",
                  "Receita",
                  "LTV",
                ].map((h) => (
                  <th key={h} className="px-4 py-3">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sources.length === 0 ? (
                <tr>
                  <td
                    colSpan={10}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    Nenhum lead neste período.
                  </td>
                </tr>
              ) : (
                sources.map((row) => (
                  <tr key={row.channel} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium">
                      {MARKETING_CHANNEL_LABELS[row.channel]}
                    </td>
                    <td className="px-4 py-3">{row.leads}</td>
                    <td className="px-4 py-3 text-red-600">{row.quentes}</td>
                    <td className="px-4 py-3 text-amber-600">{row.mornos}</td>
                    <td className="px-4 py-3 text-blue-600">{row.frios}</td>
                    <td className="px-4 py-3">{row.clientes}</td>
                    <td className="px-4 py-3">{row.contratos}</td>
                    <td className="px-4 py-3">
                      {formatPercentOrNA(row.conversao)}
                    </td>
                    <td className="px-4 py-3 font-medium text-emerald-700">
                      {formatBRL(row.receita)}
                    </td>
                    <td className="px-4 py-3">{formatBRLOrNA(row.ltv)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
