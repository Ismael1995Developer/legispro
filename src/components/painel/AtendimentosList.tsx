"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Plus, ClipboardList } from "lucide-react";
import { AREA_LABELS } from "@/lib/processos/labels";
import { formatBRL } from "@/lib/financeiro/labels";
import type { AttendanceListResult } from "@/lib/atendimentos/types";

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", { dateStyle: "short" });
}

export default function AtendimentosList() {
  const [data, setData] = useState<AttendanceListResult | null>(null);

  useEffect(() => {
    fetch("/api/painel/atendimentos")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .catch(() => setData(null));
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Atendimentos</h1>
          <p className="text-sm text-gray-500">
            Registre uma consulta e cadastre cliente, processo e honorários de
            uma vez.
          </p>
        </div>
        <Link
          href="/painel/atendimentos/novo"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark transition-colors"
        >
          <Plus className="w-4 h-4" /> Novo atendimento
        </Link>
      </div>

      {data === null ? (
        <div className="flex items-center gap-2 text-gray-400 py-16 justify-center">
          <Loader2 className="w-5 h-5 animate-spin" /> Carregando…
        </div>
      ) : data.attendances.length === 0 ? (
        <div className="border border-dashed border-gray-200 rounded-xl p-10 text-center text-sm text-gray-400 flex flex-col items-center gap-2">
          <ClipboardList className="w-6 h-6" />
          Nenhum atendimento registrado ainda.
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
          {data.attendances.map((a) => (
            <div
              key={a.id}
              className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50"
            >
              <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded bg-primary/10 text-primary-dark">
                {AREA_LABELS[a.area] ?? a.area}
              </span>
              <div className="flex-1 min-w-0">
                <Link
                  href={`/painel/clientes/${a.clientId}`}
                  className="text-sm font-medium text-gray-800 hover:underline truncate block"
                >
                  {a.clientName ?? "Cliente"}
                </Link>
                <p className="text-xs text-gray-400 truncate">
                  {a.summary ?? "Sem resumo"}
                  {a.processNumber ? ` · ${a.processNumber}` : ""}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-xs text-gray-600">{fmtDate(a.createdAt)}</p>
                {a.estimatedValue != null && (
                  <p className="text-xs font-medium text-emerald-700">
                    {formatBRL(a.estimatedValue)}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
