"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ProcessNumberCopy } from "@/components/painel/identificacao/ProcessNumberCopy";
import { Scale, Plus } from "lucide-react";
import { formatCnj } from "@/lib/processos/cnj";
import {
  AREA_LABELS,
  PROCESS_STATUS_LABELS,
  PROCESS_STATUS_CLASS,
} from "@/lib/processos/labels";
import type { ProcessListRow } from "@/lib/processos/types";

export default function ClienteProcessos({ clienteId }: { clienteId: number }) {
  const [rows, setRows] = useState<ProcessListRow[] | null>(null);

  useEffect(() => {
    fetch(`/api/painel/processos?clientId=${clienteId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setRows(d ? d.processes : []))
      .catch(() => setRows([]));
  }, [clienteId]);

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
          <Scale className="w-4 h-4 text-primary" /> Processos
        </h2>
        <Link
          href={`/painel/processos/novo?clienteId=${clienteId}`}
          className="inline-flex items-center gap-1 text-sm text-primary-dark hover:underline"
        >
          <Plus className="w-4 h-4" /> Novo processo
        </Link>
      </div>

      {rows === null ? (
        <p className="text-sm text-gray-400">Carregando…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-gray-400">
          Nenhum processo para este cliente.
        </p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {rows.map((p) => (
            <li
              key={p.id}
              className="flex items-center justify-between gap-2 py-2.5"
            >
              <span className="flex min-w-0 items-center gap-1">
                <Link
                  href={`/painel/processos/${p.id}`}
                  className="text-sm font-medium text-primary-dark hover:underline truncate"
                >
                  {formatCnj(p.processNumber)}
                </Link>
                <ProcessNumberCopy number={p.processNumber} iconOnly />
              </span>
              <span className="flex items-center gap-2 text-xs text-gray-500 shrink-0">
                {AREA_LABELS[p.area] || p.area}
                <span
                  className={`px-2 py-0.5 rounded-full font-medium ${PROCESS_STATUS_CLASS[p.status] || "bg-gray-100 text-gray-600"}`}
                >
                  {PROCESS_STATUS_LABELS[p.status] || p.status}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
