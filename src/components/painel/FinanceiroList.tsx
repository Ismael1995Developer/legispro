"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  Plus,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CircleCheck,
  CircleDashed,
  Eye,
  Trash2,
  Loader2,
} from "lucide-react";
import {
  ENTRY_STATUS_META,
  CATEGORY_LABELS,
  formatBRL,
} from "@/lib/financeiro/labels";
import type {
  EntryDetailResult,
  EntryDTO,
  EntryListResult,
  InstallmentGroupSummary,
} from "@/lib/financeiro/types";
import { Button } from "@/components/ui/button";
import { FilterSelect } from "@/components/ui/Select";
import RentabilidadeHome from "@/components/painel/rentabilidade/RentabilidadeHome";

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

  // Agrupamento de parcelas (Épico 04) — parcelas carregadas sob demanda ao
  // expandir um título, reaproveitando o endpoint de detalhe já existente.
  const [expandedGroups, setExpandedGroups] = useState<
    Record<string, EntryDTO[] | undefined>
  >({});
  const [expandingGroup, setExpandingGroup] = useState<string | null>(null);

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
      setExpandedGroups({});
    } finally {
      setLoading(false);
    }
  }, [type, status, q, from, to, page]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  const toggleExpand = async (groupId: string, sampleEntryId: number) => {
    if (expandedGroups[groupId]) {
      setExpandedGroups((prev) => ({ ...prev, [groupId]: undefined }));
      return;
    }
    setExpandingGroup(groupId);
    try {
      const res = await fetch(`/api/painel/financeiro/${sampleEntryId}`);
      if (res.ok) {
        const detail: EntryDetailResult = await res.json();
        setExpandedGroups((prev) => ({ ...prev, [groupId]: detail.title }));
      }
    } finally {
      setExpandingGroup(null);
    }
  };

  const refreshExpandedGroup = async (
    groupId: string,
    sampleEntryId: number,
  ) => {
    const res = await fetch(`/api/painel/financeiro/${sampleEntryId}`);
    if (res.ok) {
      const detail: EntryDetailResult = await res.json();
      setExpandedGroups((prev) => ({ ...prev, [groupId]: detail.title }));
    }
  };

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
    if (res.ok) {
      await load();
      if (e.installmentGroupId)
        await refreshExpandedGroup(e.installmentGroupId, e.id);
    } else alert("Não foi possível atualizar o lançamento.");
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
      {/* 1. Indicadores */}
      <div className="flex items-center justify-end flex-wrap gap-3">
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

      {/* 2. Rentabilidade — mesmo componente/cálculos, só reposicionado. */}
      <RentabilidadeHome embedded />

      {/* 3. Filtros */}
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

      {/* 4. Lançamentos */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Descrição</th>
                <th className="px-4 py-3 font-medium">Cliente/Vínculo</th>
                <th className="px-4 py-3 font-medium">Categoria</th>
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
                    colSpan={7}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    Carregando…
                  </td>
                </tr>
              )}
              {!loading && data?.entries.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    Nenhum lançamento encontrado com esses filtros.
                  </td>
                </tr>
              )}
              {!loading &&
                data &&
                renderRows({
                  data,
                  expandedGroups,
                  expandingGroup,
                  toggleExpand,
                  togglePaid,
                  remove,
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

function renderRows({
  data,
  expandedGroups,
  expandingGroup,
  toggleExpand,
  togglePaid,
  remove,
}: {
  data: EntryListResult;
  expandedGroups: Record<string, EntryDTO[] | undefined>;
  expandingGroup: string | null;
  toggleExpand: (groupId: string, sampleEntryId: number) => void;
  togglePaid: (e: EntryDTO) => void;
  remove: (e: EntryDTO) => void;
}) {
  const rendered = new Set<string>();
  const rows: React.ReactNode[] = [];

  for (const e of data.entries) {
    const gid = e.installmentGroupId;
    if (gid) {
      if (rendered.has(gid)) continue;
      rendered.add(gid);
      const summary = data.groupSummaries[gid];
      const isExpanded = Boolean(expandedGroups[gid]);
      rows.push(
        <GroupRow
          key={`group-${gid}`}
          entry={e}
          summary={summary}
          expanded={isExpanded}
          loading={expandingGroup === gid}
          onToggle={() => toggleExpand(gid, e.id)}
        />,
      );
      if (isExpanded) {
        for (const parcel of expandedGroups[gid] ?? []) {
          rows.push(
            <EntryRow
              key={parcel.id}
              e={parcel}
              indented
              togglePaid={togglePaid}
              remove={remove}
            />,
          );
        }
      }
      continue;
    }
    rows.push(
      <EntryRow key={e.id} e={e} togglePaid={togglePaid} remove={remove} />,
    );
  }

  return rows;
}

function ClienteVinculoCell({
  e,
}: {
  e: Pick<EntryDTO, "clientId" | "clientName" | "id" | "type">;
}) {
  if (e.clientId && e.clientName) {
    return (
      <Link
        href={`/painel/clientes/${e.clientId}?tab=financeiro&entryId=${e.id}`}
        className="font-medium text-primary-dark hover:underline"
      >
        {e.clientName}
      </Link>
    );
  }
  return (
    <span className="text-gray-400">
      {e.type === "despesa" ? "Escritório" : "—"}
    </span>
  );
}

function EntryRow({
  e,
  indented,
  togglePaid,
  remove,
}: {
  e: EntryDTO;
  indented?: boolean;
  togglePaid: (e: EntryDTO) => void;
  remove: (e: EntryDTO) => void;
}) {
  const meta = ENTRY_STATUS_META[e.status];
  const isReceita = e.type === "receita";
  return (
    <tr
      className={
        indented ? "bg-gray-50/60 hover:bg-gray-50" : "hover:bg-gray-50"
      }
      title={e.description}
    >
      <td className="px-4 py-3">
        <span
          className={
            indented ? "pl-6 text-gray-600" : "font-medium text-gray-900"
          }
        >
          {indented && "↳ "}
          {e.description}
        </span>
        {e.installmentTotal > 1 && (
          <span className="ml-2 text-xs text-gray-400">
            Parcela {e.installmentNumber}/{e.installmentTotal}
          </span>
        )}
      </td>
      <td className="px-4 py-3">
        <ClienteVinculoCell e={e} />
      </td>
      <td className="px-4 py-3 text-gray-500">
        {e.category ? (CATEGORY_LABELS[e.category] ?? e.category) : "—"}
      </td>
      <td className="px-4 py-3 text-gray-500">{formatDate(e.dueDate)}</td>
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
          <Link
            href={`/painel/financeiro/${e.id}`}
            title="Abrir"
            className="text-gray-400 hover:text-primary p-1"
          >
            <Eye className="w-4 h-4" />
          </Link>
          <button
            onClick={() => togglePaid(e)}
            title={e.status === "pago" ? "Reabrir" : "Dar baixa"}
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
}

function GroupRow({
  entry,
  summary,
  expanded,
  loading,
  onToggle,
}: {
  entry: EntryDTO;
  summary: InstallmentGroupSummary | undefined;
  expanded: boolean;
  loading: boolean;
  onToggle: () => void;
}) {
  const isReceita = entry.type === "receita";
  const totalCount = summary?.totalCount ?? entry.installmentTotal;
  const paidCount = summary?.paidCount ?? 0;
  const pendingCount = summary?.pendingCount ?? 0;
  const totalAmount = summary?.totalAmount ?? entry.amount;

  return (
    <tr className="bg-gray-50/40 hover:bg-gray-50">
      <td className="px-4 py-3">
        <button
          type="button"
          onClick={onToggle}
          className="inline-flex items-center gap-1.5 font-medium text-gray-900 hover:text-primary-dark"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
          ) : expanded ? (
            <ChevronDown className="w-4 h-4 text-gray-400" />
          ) : (
            <ChevronRight className="w-4 h-4 text-gray-400" />
          )}
          {entry.description}
        </button>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 pl-6 text-xs text-gray-500">
          <span>{totalCount} parcelas</span>
          {paidCount > 0 && (
            <span className="text-emerald-600">{paidCount} pagas</span>
          )}
          {pendingCount > 0 && (
            <span className="text-amber-600">{pendingCount} pendentes</span>
          )}
        </div>
      </td>
      <td className="px-4 py-3">
        <ClienteVinculoCell e={entry} />
      </td>
      <td className="px-4 py-3 text-gray-500">
        {entry.category
          ? (CATEGORY_LABELS[entry.category] ?? entry.category)
          : "—"}
      </td>
      <td className="px-4 py-3 text-gray-500">
        {summary?.nextDueDate ? formatDate(summary.nextDueDate) : "—"}
      </td>
      <td
        className={`px-4 py-3 text-right font-medium ${isReceita ? "text-emerald-700" : "text-red-600"}`}
      >
        {isReceita ? "+" : "−"} {formatBRL(totalAmount)}
      </td>
      <td className="px-4 py-3">
        <span
          className={`px-2 py-0.5 rounded-full text-xs font-medium ${
            pendingCount === 0 && totalCount > 0
              ? "bg-emerald-100 text-emerald-700"
              : "bg-amber-100 text-amber-700"
          }`}
        >
          {pendingCount === 0 && totalCount > 0 ? "Pago" : "Em aberto"}
        </span>
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center justify-end gap-1">
          <Link
            href={`/painel/financeiro/${entry.id}`}
            title="Abrir título"
            className="text-gray-400 hover:text-primary p-1"
          >
            <Eye className="w-4 h-4" />
          </Link>
        </div>
      </td>
    </tr>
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
