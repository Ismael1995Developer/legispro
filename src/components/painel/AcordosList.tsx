"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  FilterX,
  HandCoins,
  Loader2,
  Plus,
  Search,
} from "lucide-react";
import { EntityCombobox, type ComboboxOption } from "./agenda/EntityCombobox";
import { fetchClientOptions } from "./agenda/pickers";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/button";
import type { AgreementListResult } from "@/lib/acordos/types";
import type { AgreementStatus } from "@/lib/acordos/status";
import type { AgreementSortKey } from "@/lib/acordos/validation";
import { formatBRL } from "@/lib/financeiro/labels";
import { downloadExport } from "@/components/painel/dados/download-export";
import { dateKeyInSaoPaulo } from "@/lib/dashboard/date";
import { cn } from "@/lib/utils";

const STATUS: Record<AgreementStatus, { label: string; className: string }> = {
  previsto: { label: "Previsto", className: "bg-blue-50 text-blue-700" },
  pendente: { label: "Pendente", className: "bg-amber-50 text-amber-700" },
  pago: { label: "Pago", className: "bg-emerald-50 text-emerald-700" },
  atrasado: { label: "Atrasado", className: "bg-red-100 text-red-800" },
  cancelado: { label: "Cancelado", className: "bg-gray-100 text-gray-600" },
};

const MONTHS_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

interface SortOption {
  value: string;
  sort: AgreementSortKey;
  direction: "asc" | "desc";
  label: string;
}

const SORT_OPTIONS: SortOption[] = [
  {
    value: "client-asc",
    sort: "client",
    direction: "asc",
    label: "Cliente — A → Z",
  },
  {
    value: "client-desc",
    sort: "client",
    direction: "desc",
    label: "Cliente — Z → A",
  },
  {
    value: "amount-asc",
    sort: "amount",
    direction: "asc",
    label: "Valor — menor → maior",
  },
  {
    value: "amount-desc",
    sort: "amount",
    direction: "desc",
    label: "Valor — maior → menor",
  },
  {
    value: "dueDate-asc",
    sort: "dueDate",
    direction: "asc",
    label: "Vencimento — mais antigo",
  },
  {
    value: "dueDate-desc",
    sort: "dueDate",
    direction: "desc",
    label: "Vencimento — mais recente",
  },
  {
    value: "installmentNumber-asc",
    sort: "installmentNumber",
    direction: "asc",
    label: "Parcela — menor → maior",
  },
  {
    value: "installmentNumber-desc",
    sort: "installmentNumber",
    direction: "desc",
    label: "Parcela — maior → menor",
  },
  { value: "status-asc", sort: "status", direction: "asc", label: "Status" },
  {
    value: "createdAt-desc",
    sort: "createdAt",
    direction: "desc",
    label: "Data de criação — mais recente",
  },
  {
    value: "createdAt-asc",
    sort: "createdAt",
    direction: "asc",
    label: "Data de criação — mais antiga",
  },
  {
    value: "agreementNumber-asc",
    sort: "agreementNumber",
    direction: "asc",
    label: "Número do acordo — crescente",
  },
  {
    value: "agreementNumber-desc",
    sort: "agreementNumber",
    direction: "desc",
    label: "Número do acordo — decrescente",
  },
];
const DEFAULT_SORT_VALUE = "client-asc";

const inputClass =
  "w-full min-w-0 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

function formatDate(iso: string | null) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date(iso));
}

function currentSaoPauloParts(): { month: number; year: number } {
  const [year, month] = dateKeyInSaoPaulo().split("-").map(Number);
  return { month, year };
}

export default function AcordosList({
  clientId,
  processId,
}: {
  clientId?: number;
  processId?: number;
}) {
  const isEmbedded = Boolean(clientId || processId);
  const [data, setData] = useState<AgreementListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [responsibleId, setResponsibleId] = useState("");
  const [sortValue, setSortValue] = useState(DEFAULT_SORT_VALUE);
  const [selectedClient, setSelectedClient] = useState<ComboboxOption | null>(
    null,
  );
  const [page, setPage] = useState(1);
  const [users, setUsers] = useState<{ id: number; name: string }[]>([]);
  const [exporting, setExporting] = useState(false);

  const initialPeriod = useMemo(currentSaoPauloParts, []);
  const [periodMonth, setPeriodMonth] = useState<number | null>(
    initialPeriod.month,
  );
  const [periodYear, setPeriodYear] = useState(initialPeriod.year);
  const yearOptions = useMemo(() => {
    const base = initialPeriod.year;
    return Array.from({ length: 7 }, (_, index) => base - 5 + index);
  }, [initialPeriod.year]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setQ(params.get("q") ?? "");
    setStatus(params.get("status") ?? "");
    setFrom(params.get("from") ?? "");
    setTo(params.get("to") ?? "");
    setCreatedFrom(params.get("createdFrom") ?? "");
    setCreatedTo(params.get("createdTo") ?? "");
    setResponsibleId(params.get("responsibleId") ?? "");
    const urlSort = params.get("sort");
    const urlDirection = params.get("direction");
    const matchedSort = SORT_OPTIONS.find(
      (option) => option.sort === urlSort && option.direction === urlDirection,
    );
    if (matchedSort) setSortValue(matchedSort.value);
    const urlPeriodYear = params.get("periodYear");
    if (urlPeriodYear) {
      setPeriodYear(Number(urlPeriodYear));
      setPeriodMonth(
        params.get("periodMonth") ? Number(params.get("periodMonth")) : null,
      );
    }
    fetch("/api/painel/advogados")
      .then((response) => (response.ok ? response.json() : null))
      .then((result) => setUsers(result?.users ?? []))
      .catch(() => setUsers([]));
  }, []);

  const sortOption =
    SORT_OPTIONS.find((option) => option.value === sortValue) ??
    SORT_OPTIONS[0];

  const effectiveClientId = clientId ?? selectedClient?.id;
  const params = useMemo(() => {
    const value = new URLSearchParams({ page: String(page) });
    if (q.trim()) value.set("q", q.trim());
    if (status) value.set("status", status);
    if (from) value.set("from", from);
    if (to) value.set("to", to);
    if (createdFrom) value.set("createdFrom", createdFrom);
    if (createdTo) value.set("createdTo", createdTo);
    if (responsibleId) value.set("responsibleId", responsibleId);
    if (effectiveClientId) value.set("clientId", String(effectiveClientId));
    if (processId) value.set("processId", String(processId));
    value.set("sort", sortOption.sort);
    value.set("direction", sortOption.direction);
    value.set("periodYear", String(periodYear));
    if (periodMonth) value.set("periodMonth", String(periodMonth));
    return value;
  }, [
    createdFrom,
    createdTo,
    effectiveClientId,
    from,
    page,
    periodMonth,
    periodYear,
    processId,
    q,
    responsibleId,
    sortOption.direction,
    sortOption.sort,
    status,
    to,
  ]);

  async function handleExport() {
    setExporting(true);
    try {
      const filters: Record<string, unknown> = {};
      if (q.trim()) filters.q = q.trim();
      if (responsibleId) filters.responsibleId = Number(responsibleId);
      if (effectiveClientId) filters.clientId = Number(effectiveClientId);
      if (createdFrom) filters.createdFrom = createdFrom;
      if (createdTo) filters.createdTo = createdTo;
      const errorMsg = await downloadExport("acordos", filters);
      if (errorMsg) alert(errorMsg);
    } finally {
      setExporting(false);
    }
  }

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/painel/acordos?${params}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Não foi possível carregar");
      setData(result);
      if (!isEmbedded && typeof window !== "undefined") {
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}?${params.toString()}`,
        );
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Erro ao carregar acordos",
      );
    } finally {
      setLoading(false);
    }
  }, [isEmbedded, params]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  function clearFilters() {
    setQ("");
    setStatus("");
    setFrom("");
    setTo("");
    setCreatedFrom("");
    setCreatedTo("");
    setResponsibleId("");
    if (!clientId) setSelectedClient(null);
    setSortValue(DEFAULT_SORT_VALUE);
    setPage(1);
  }

  const hasActiveFilters = Boolean(
    q ||
      status ||
      from ||
      to ||
      createdFrom ||
      createdTo ||
      responsibleId ||
      (!clientId && selectedClient) ||
      sortValue !== DEFAULT_SORT_VALUE,
  );

  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;
  const newHref = effectiveClientId
    ? `/painel/acordos/novo?clienteId=${effectiveClientId}`
    : "/painel/acordos/novo";
  const hasDespesaLegado = data?.rows.some((row) => row.type === "despesa");
  const periodLabel = data
    ? data.period.month
      ? `${MONTHS_PT[data.period.month - 1]} / ${data.period.year}`
      : `Ano inteiro / ${data.period.year}`
    : "";

  return (
    <div className="space-y-5">
      {!isEmbedded && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Acordos</h1>
            <p className="text-sm text-gray-500">
              Parcelas a receber integradas ao Financeiro.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              onClick={handleExport}
              loading={exporting}
            >
              <Download className="h-4 w-4" /> Exportar Excel
            </Button>
            <Link
              href={newHref}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
            >
              <Plus className="h-4 w-4" /> Novo acordo
            </Link>
          </div>
        </div>
      )}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-gray-700">
              Indicadores {data ? `— ${periodLabel}` : ""}
            </h2>
            {loading && data && (
              <Loader2
                className="h-3.5 w-3.5 animate-spin text-gray-400"
                aria-label="Atualizando indicadores"
              />
            )}
          </div>
          <div className="flex items-center gap-2">
            <Select
              aria-label="Mês do período"
              compact
              placeholder=""
              value={periodMonth === null ? "all" : String(periodMonth)}
              onChange={(event) =>
                setPeriodMonth(
                  event.target.value === "all"
                    ? null
                    : Number(event.target.value),
                )
              }
            >
              <option value="all">Ano inteiro</option>
              {MONTHS_PT.map((label, index) => (
                <option key={label} value={index + 1}>
                  {label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Ano do período"
              compact
              placeholder=""
              value={String(periodYear)}
              onChange={(event) => setPeriodYear(Number(event.target.value))}
            >
              {yearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {(
            [
              {
                label: "Valores previstos",
                value: data?.totals.previsto ?? 0,
                icon: HandCoins,
                tone: "text-blue-700",
              },
              {
                label: "Pagos",
                value: data?.totals.pago ?? 0,
                icon: CheckCircle2,
                tone: "text-emerald-700",
              },
              {
                label: "Pendentes",
                value: data?.totals.pendente ?? 0,
                icon: Clock3,
                tone: "text-amber-700",
              },
              {
                label: "Atrasados",
                value: data?.totals.atrasado ?? 0,
                icon: AlertTriangle,
                tone: "text-red-700",
              },
            ] as const
          ).map((card) => (
            <div
              key={card.label}
              className={cn(
                "rounded-xl border border-gray-200 bg-white p-4 transition-opacity",
                loading && !data && "animate-pulse",
                loading && data && "opacity-60",
              )}
            >
              <div
                className={`mb-2 flex items-center gap-2 text-xs font-medium ${card.tone}`}
              >
                <card.icon className="h-4 w-4" /> {card.label}
              </div>
              <p className="text-lg font-bold text-gray-900">
                {data ? formatBRL(card.value) : "—"}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
        <label className="relative block">
          <span className="sr-only">Pesquisar</span>
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={q}
            onChange={(event) => {
              setQ(event.target.value);
              setPage(1);
            }}
            placeholder="Cliente, empresa, acordo ou processo"
            className={`${inputClass} pl-9`}
          />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
          {!clientId && (
            <EntityCombobox
              value={selectedClient}
              onChange={(option) => {
                setSelectedClient(option);
                setPage(1);
              }}
              fetchOptions={fetchClientOptions}
              placeholder="Filtrar cliente"
            />
          )}
          <Select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            aria-label="Status"
            placeholder="Todos os status"
          >
            {Object.entries(STATUS).map(([value, meta]) => (
              <option key={value} value={value}>
                {meta.label}
              </option>
            ))}
          </Select>
          <Select
            value={sortValue}
            onChange={(e) => {
              setSortValue(e.target.value);
              setPage(1);
            }}
            aria-label="Ordenar por"
            placeholder=""
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <Select
            value={responsibleId}
            onChange={(e) => {
              setResponsibleId(e.target.value);
              setPage(1);
            }}
            aria-label="Responsável"
            placeholder="Todos os responsáveis"
          >
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="min-w-0 sm:max-w-xs sm:flex-1">
            <span className="mb-1 block text-xs font-medium text-gray-500">
              Vencimento
            </span>
            <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
              <input
                aria-label="Vencimento inicial"
                type="date"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setPage(1);
                }}
                className={inputClass}
              />
              <input
                aria-label="Vencimento final"
                type="date"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setPage(1);
                }}
                className={inputClass}
              />
            </div>
          </div>
          <div className="min-w-0 sm:max-w-xs sm:flex-1">
            <span className="mb-1 block text-xs font-medium text-gray-500">
              Criado em
            </span>
            <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
              <input
                aria-label="Criado a partir de"
                type="date"
                value={createdFrom}
                onChange={(e) => {
                  setCreatedFrom(e.target.value);
                  setPage(1);
                }}
                className={inputClass}
              />
              <input
                aria-label="Criado até"
                type="date"
                value={createdTo}
                onChange={(e) => {
                  setCreatedTo(e.target.value);
                  setPage(1);
                }}
                className={inputClass}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={clearFilters}
            disabled={!hasActiveFilters}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 sm:ml-auto"
          >
            <FilterX className="h-4 w-4" /> Limpar filtros
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {!data ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-gray-500">
          <Loader2 className="h-5 w-5 animate-spin" /> Carregando acordos…
        </div>
      ) : (
        <div
          className={cn(
            "space-y-5 transition-opacity",
            loading && "opacity-60",
          )}
        >
          {data.rows.length ? (
            <>
              <div className="hidden overflow-x-auto rounded-xl border border-gray-200 bg-white md:block">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                    <tr>
                      {[
                        "Cliente",
                        "Empresa",
                        "Parcela",
                        "Valor",
                        "Vencimento",
                        "Pagamento",
                        ...(hasDespesaLegado ? ["Tipo"] : []),
                        "Status",
                        "Ações",
                      ].map((label) => (
                        <th key={label} className="px-4 py-3">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data.rows.map((row) => (
                      <tr key={row.id} className="hover:bg-gray-50">
                        <td className="max-w-[220px] truncate px-4 py-3 font-medium text-gray-900">
                          <Link
                            href={`/painel/clientes/${row.clientId}?tab=acordos`}
                            className="hover:text-primary"
                          >
                            {row.clientName}
                          </Link>
                        </td>
                        <td className="max-w-[160px] truncate px-4 py-3 text-gray-500">
                          {row.company || "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {row.installmentNumber}/{row.installmentTotal}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums">
                          {formatBRL(row.amount)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {formatDate(row.dueDate)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {formatDate(row.paidAt)}
                        </td>
                        {hasDespesaLegado && (
                          <td className="whitespace-nowrap px-4 py-3">
                            {row.type === "receita" ? "A receber" : "A pagar"}
                          </td>
                        )}
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={`rounded-full px-2 py-1 text-xs font-medium ${STATUS[row.status].className}`}
                          >
                            {STATUS[row.status].label}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <Link
                            href={`/painel/acordos/${row.agreementId}`}
                            className="font-medium text-primary-dark hover:underline"
                          >
                            Abrir
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="space-y-3 md:hidden">
                {data.rows.map((row) => (
                  <Link
                    key={row.id}
                    href={`/painel/acordos/${row.agreementId}`}
                    className="block rounded-xl border border-gray-200 bg-white p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-gray-900">
                          {row.clientName}
                        </p>
                        <p className="truncate text-xs text-gray-500">
                          {row.company ||
                            row.processNumber ||
                            "Sem empresa/processo"}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-1 text-xs font-medium ${STATUS[row.status].className}`}
                      >
                        {STATUS[row.status].label}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                      <span>
                        Parcela {row.installmentNumber}/{row.installmentTotal}
                      </span>
                      <strong className="text-right tabular-nums">
                        {formatBRL(row.amount)}
                      </strong>
                      <span className="text-gray-500">
                        Vence em {formatDate(row.dueDate)}
                      </span>
                      {hasDespesaLegado && (
                        <span className="text-right text-gray-500">
                          {row.type === "receita" ? "A receber" : "A pagar"}
                        </span>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-gray-500">
                <span>
                  {data.total} parcelas · página {data.page} de {totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((value) => value - 1)}
                    className="rounded-lg border border-gray-200 p-2 disabled:opacity-40"
                    aria-label="Página anterior"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((value) => value + 1)}
                    className="rounded-lg border border-gray-200 p-2 disabled:opacity-40"
                    aria-label="Próxima página"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-gray-300 bg-white py-14 text-center">
              <HandCoins className="mx-auto mb-3 h-8 w-8 text-gray-300" />
              <p className="text-sm text-gray-500">
                Nenhuma parcela encontrada.
              </p>
              <Link
                href={newHref}
                className="mt-2 inline-block text-sm font-medium text-primary-dark hover:underline"
              >
                Cadastrar acordo
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
