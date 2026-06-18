"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Wallet, Plus } from "lucide-react";
import { ENTRY_STATUS_META, formatBRL } from "@/lib/financeiro/labels";
import type { EntryListResult } from "@/lib/financeiro/types";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", { dateStyle: "short" });
}

export default function ClienteFinanceiro({
  clienteId,
}: {
  clienteId: number;
}) {
  const [data, setData] = useState<EntryListResult | null>(null);

  useEffect(() => {
    fetch(`/api/painel/financeiro?clientId=${clienteId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .catch(() => {});
  }, [clienteId]);

  const entries = data?.entries.slice(0, 5) ?? [];

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
          <Wallet className="w-4 h-4 text-primary" /> Financeiro
        </h2>
        <Link
          href={`/painel/financeiro/novo?clienteId=${clienteId}`}
          className="inline-flex items-center gap-1 text-sm text-primary-dark hover:underline"
        >
          <Plus className="w-4 h-4" /> Novo lançamento
        </Link>
      </div>

      {data && (
        <div className="grid grid-cols-2 gap-3 mb-3">
          <div className="rounded-lg bg-amber-50 p-3">
            <p className="text-xs text-amber-700">A receber</p>
            <p className="text-lg font-bold text-amber-700">
              {formatBRL(data.summary.aReceber)}
            </p>
          </div>
          <div className="rounded-lg bg-emerald-50 p-3">
            <p className="text-xs text-emerald-700">Recebido</p>
            <p className="text-lg font-bold text-emerald-700">
              {formatBRL(data.summary.recebido)}
            </p>
          </div>
        </div>
      )}

      {data === null ? (
        <p className="text-sm text-gray-400">Carregando…</p>
      ) : entries.length === 0 ? (
        <p className="text-sm text-gray-400">
          Nenhum lançamento para este cliente.
        </p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {entries.map((e) => {
            const meta = ENTRY_STATUS_META[e.status];
            return (
              <li
                key={e.id}
                className="flex items-center justify-between gap-2 py-2"
              >
                <Link
                  href={`/painel/financeiro/${e.id}`}
                  className="text-sm text-primary-dark hover:underline truncate"
                >
                  {e.description}
                </Link>
                <span className="flex items-center gap-2 shrink-0 text-xs">
                  <span className="text-gray-600">
                    {formatDate(e.dueDate)} · {formatBRL(e.amount)}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-medium ${meta.badge}`}
                  >
                    {meta.label}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
