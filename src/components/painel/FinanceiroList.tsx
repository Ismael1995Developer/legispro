"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  Plus,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleDashed,
  Trash2,
} from "lucide-react";
import {
  ENTRY_STATUS_META,
  ENTRY_TYPE_LABELS,
  formatBRL,
} from "@/lib/financeiro/labels";
import type { EntryDTO, EntryListResult } from "@/lib/financeiro/types";
import { Button } from "@/components/ui/button";
import { FilterSelect } from "@/components/ui/Select";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", { dateStyle: "short" });
}

export default function FinanceiroList() {
  const [data, setData] = useState<EntryListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialType = params.get("type");
    const initialStatus = params.get("status");
    if (initialType === "receita" || initialType === "despesa")
      setType(initialType);
    if (
      initialStatus === "pendente" ||
      initialStatus === "vencido" ||
      initialStatus === "pago" ||
      initialStatus === "cancelado" ||
      initialStatus === "aberto"
    )
      setStatus(initialStatus);
    setFrom(params.get("from") ?? "");
    setTo(params.get("to") ?? "");
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (type) params.set("type", type);
      if (status) params.set("status", status);
      if (q.trim()) params.set("q", q.trim());
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      params.set("page", String(page));

      const res = await fetch(`/api/painel/financeiro?${params.toString()}`);
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [type, status, q, from, to, page]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  const togglePaid = async (e: EntryDTO) => {
    let payload: Record<string, unknown> = { paid: e.status !== "pago" };
    if (e.status !== "pago") {
      const today = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Sao_Paulo",
      }).format(new Date());
      const paidAt = window.prompt(
        "Data efetiva do pagamento (AAAA-MM-DD):",
        today,
      );
      if (!paidAt) return;
      const paidAmount = window.prompt(
        "Valor efetivamente pago (R$):",
        String(e.amount).replace(".", ","),
      );
      if (!paidAmount) return;
      payload = { paid: true, paidAt, paidAmount };
    }
    const res = await fetch(`/api/painel/financeiro/${e.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) load();
    else alert("Não foi possível atualizar o lançamento.");
  };

  const remove = async (e: EntryDTO) => {
    if (!confirm(`Excluir o lançamento "${e.description}"?`)) return;
    const res = await fetch(`/api/painel/financeiro/${e.id}`, {
      method: "DELETE",
    });
    if (res.ok) load();
    else if (res.status === 403)
      alert("Apenas administradores podem excluir lançamentos.");
    else alert("Não foi possível excluir o lançamento.");
  };

  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Financeiro</h1>
          <p className="text-sm text-gray-500">
            Honorários, cobranças e despesas do escritório.
          </p>
        </div>
        <Button asChild>
          <Link href="/painel/financeiro/novo">
            <Plus className="w-4 h-4" /> Novo lançamento
          </Link>
        </Button>
      </div>

      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <SummaryCard
            label="A receber"
            value={data.summary.aReceber}
            tone="amber"
          />
          <SummaryCard
            label="Recebido"
            value={data.summary.recebido}
            tone="emerald"
          />
          <SummaryCard label="A pagar" value={data.summary.aPagar} tone="red" />
          <SummaryCard label="Saldo" value={data.summary.saldo} tone="slate" />
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap items-center gap-3">
        <FilterSelect
          aria-label="Tipo de lançamento"
          placeholder="Receitas e despesas"
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setPage(1);
          }}
        >
          <option value="receita">Receitas</option>
          <option value="despesa">Despesas</option>
        </FilterSelect>

        <FilterSelect
          aria-label="Status do lançamento"
          placeholder="Todos os status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="pendente">Pendentes</option>
          <option value="aberto">Carteira aberta</option>
          <option value="vencido">Vencidos</option>
          <option value="pago">Pagos</option>
          <option value="cancelado">Cancelados</option>
        </FilterSelect>

        <input
          type="date"
          aria-label="Período a partir de"
          value={from}
          onChange={(event) => {
            setFrom(event.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
        <input
          type="date"
          aria-label="Período até"
          value={to}
          onChange={(event) => {
            setTo(event.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />

        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar por descrição ou cliente…"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-200 text-sm"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Descrição</th>
                <th className="px-4 py-3 font-medium">Cliente</th>
                <th className="px-4 py-3 font-medium">Vencimento</th>
                <th className="px-4 py-3 font-medium text-right">Valor</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    Carregando…
                  </td>
                </tr>
              )}
              {!loading && data?.entries.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    Nenhum lançamento encontrado com esses filtros.
                  </td>
                </tr>
              )}
              {!loading &&
                data?.entries.map((e) => {
                  const meta = ENTRY_STATUS_META[e.status];
                  const isReceita = e.type === "receita";
                  return (
                    <tr key={e.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3">
                        <Link
                          href={`/painel/financeiro/${e.id}`}
                          className="font-medium text-primary-dark hover:underline"
                        >
                          {e.description}
                        </Link>
                        <div className="text-xs text-gray-400">
                          {ENTRY_TYPE_LABELS[e.type]}
                          {e.installmentTotal > 1 &&
                            ` · parcela ${e.installmentNumber}/${e.installmentTotal}`}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {e.clientId && e.clientName ? (
                          <Link
                            href={`/painel/clientes/${e.clientId}?tab=financeiro&entryId=${e.id}`}
                            className="hover:text-primary hover:underline"
                          >
                            {e.clientName}
                          </Link>
                        ) : (
                          <Link
                            href={`/painel/financeiro/${e.id}/editar`}
                            className="font-medium text-amber-700 hover:underline"
                          >
                            Vincular cliente
                          </Link>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-500">
                        {formatDate(e.dueDate)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-medium ${isReceita ? "text-emerald-700" : "text-red-600"}`}
                      >
                        {isReceita ? "+" : "−"} {formatBRL(e.amount)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-medium ${meta.badge}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => togglePaid(e)}
                            title={
                              e.status === "pago" ? "Reabrir" : "Dar baixa"
                            }
                            className="text-gray-400 hover:text-emerald-600 p-1"
                          >
                            {e.status === "pago" ? (
                              <CircleCheck className="w-5 h-5 text-emerald-500" />
                            ) : (
                              <CircleDashed className="w-5 h-5" />
                            )}
                          </button>
                          <button
                            onClick={() => remove(e)}
                            title="Excluir"
                            className="text-gray-300 hover:text-red-600 p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        {data && data.total > data.pageSize && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 text-sm text-gray-500">
            <span>
              {data.total} lançamentos · página {data.page} de {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40 hover:bg-gray-50"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40 hover:bg-gray-50"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const TONE: Record<string, string> = {
  amber: "text-amber-600",
  emerald: "text-emerald-600",
  red: "text-red-600",
  slate: "text-gray-900",
};

function SummaryCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: string;
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
        {label}
      </p>
      <p className={`text-xl font-bold ${TONE[tone] || "text-gray-900"}`}>
        {formatBRL(value)}
      </p>
    </div>
  );
}
