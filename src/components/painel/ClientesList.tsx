"use client";

import { useDebouncedLoad } from "@/hooks/useDebouncedLoad";
import { SkeletonTableRows } from "@/components/ui/Loading";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  UserSquare2,
  Building2,
  Plus,
  ChevronLeft,
  ChevronRight,
  Download,
} from "lucide-react";
import { formatCpfCnpj } from "@/lib/clientes/cpf-cnpj";
import type { ClientDTO, ClientListResult } from "@/lib/clientes/types";
import { Button } from "@/components/ui/button";
import { BrDateInput } from "@/components/ui/BrDateInput";
import { FilterSelect } from "@/components/ui/Select";
import { downloadExport } from "@/components/painel/dados/download-export";
import {
  ResponsibilityFilters,
  TransferBar,
  useResponsibilityOptions,
} from "@/components/painel/organizacao/Responsabilidade";
import {
  CADASTRO_PERIODS,
  CADASTRO_PERIOD_LABELS,
  cadastroPeriodFromRange,
  cadastroPresetRange,
  type CadastroPeriod,
} from "@/lib/clientes/cadastro-period";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", { dateStyle: "short" });
}

function clientDoc(c: ClientDTO): string {
  const doc = c.type === "PJ" ? c.cnpj : c.cpf;
  return doc ? formatCpfCnpj(doc) : "—";
}

function clientContact(c: ClientDTO): string {
  return c.email || c.phone || c.cellphone || c.whatsapp || "—";
}

export default function ClientesList() {
  const [data, setData] = useState<ClientListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [q, setQ] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [period, setPeriod] = useState<CadastroPeriod>("all");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  // A5.1A: departamento, responsável e seleção para transferência.
  const [departmentId, setDepartmentId] = useState("");
  const [responsibleId, setResponsibleId] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const { departments, responsibles } = useResponsibilityOptions("clients");

  async function handleExport() {
    setExporting(true);
    try {
      const filters: Record<string, unknown> = {};
      if (type) filters.type = type;
      if (statusFilter) filters.status = statusFilter;
      if (q.trim()) filters.q = q.trim();
      if (createdFrom) filters.createdFrom = createdFrom;
      if (createdTo) filters.createdTo = createdTo;
      const error = await downloadExport("clientes", filters);
      if (error) alert(error);
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialType = params.get("type");
    const initialStatus = params.get("status");
    if (initialType === "PF" || initialType === "PJ") setType(initialType);
    if (initialStatus === "active" || initialStatus === "inactive") {
      setStatusFilter(initialStatus);
    }
    const from = params.get("createdFrom") ?? "";
    const to = params.get("createdTo") ?? "";
    setCreatedFrom(from);
    setCreatedTo(to);
    setPeriod(cadastroPeriodFromRange(from, to));
  }, []);

  function applyPeriod(next: CadastroPeriod) {
    setPeriod(next);
    setPage(1);
    if (next === "all") {
      setCreatedFrom("");
      setCreatedTo("");
      return;
    }
    if (next === "custom") return;
    const range = cadastroPresetRange(next);
    setCreatedFrom(range.from);
    setCreatedTo(range.to);
  }

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (type) params.set("type", type);
        if (statusFilter) params.set("status", statusFilter);
        if (q.trim()) params.set("q", q.trim());
        if (createdFrom) params.set("createdFrom", createdFrom);
        if (createdTo) params.set("createdTo", createdTo);
        if (departmentId) params.set("departamentoId", departmentId);
        if (responsibleId) params.set("responsavelId", responsibleId);
        params.set("page", String(page));

        const res = await fetch(`/api/painel/clientes?${params.toString()}`, {
          signal,
        });
        if (res.ok && !signal?.aborted) setData(await res.json());
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [
      type,
      statusFilter,
      q,
      createdFrom,
      createdTo,
      page,
      departmentId,
      responsibleId,
    ],
  );
  // Seleção vale só para a página e os filtros atuais.
  useEffect(
    () => setSelected([]),
    [type, statusFilter, q, createdFrom, createdTo, page],
  );

  // Debounce de busca + recarregamento ao mudar filtros; cancela a anterior.
  useDebouncedLoad(load, 300);

  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            onClick={handleExport}
            loading={exporting}
          >
            <Download className="w-4 h-4" /> Exportar Excel
          </Button>
          <Button asChild>
            <Link href="/painel/clientes/novo">
              <Plus className="w-4 h-4" /> Novo cliente
            </Link>
          </Button>
        </div>
      </div>

      {/* Estatísticas */}
      {data && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          <StatCard label="Total" value={data.stats.total} />
          <StatCard label="Pessoa Física" value={data.stats.pf} />
          <StatCard label="Pessoa Jurídica" value={data.stats.pj} />
          <StatCard label="Inativos" value={data.stats.inactive} muted />
          <StatCard label="Sem processo" value={data.stats.withoutProcess} />
        </div>
      )}

      {/* FQ-011: filtros em grid no mobile; datas/calendário sem clip do container */}
      <div className="grid min-w-0 grid-cols-1 gap-3 overflow-visible rounded-xl border border-gray-200 bg-white p-4 sm:flex sm:flex-wrap sm:items-center">
        <div className="min-w-0 w-full sm:w-40 [&>div]:w-full">
          <FilterSelect
            aria-label="Tipo de cliente"
            placeholder="Todos os tipos"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
          >
            <option value="PF">Pessoa Física</option>
            <option value="PJ">Pessoa Jurídica</option>
          </FilterSelect>
        </div>

        <div className="min-w-0 w-full sm:w-44 [&>div]:w-full">
          <FilterSelect
            aria-label="Status do cliente"
            placeholder="Ativos e inativos"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="active">Somente ativos</option>
            <option value="inactive">Somente inativos</option>
          </FilterSelect>
        </div>

        <div className="min-w-0 w-full sm:w-44 [&>div]:w-full">
          <FilterSelect
            aria-label="Período de cadastro"
            placeholder=""
            value={period}
            onChange={(event) =>
              applyPeriod(event.target.value as CadastroPeriod)
            }
          >
            {CADASTRO_PERIODS.map((value) => (
              <option key={value} value={value}>
                {CADASTRO_PERIOD_LABELS[value]}
              </option>
            ))}
          </FilterSelect>
        </div>
        {period === "custom" && (
          <>
            <BrDateInput
              aria-label="Cadastro a partir de"
              value={createdFrom}
              onChange={(value) => {
                setCreatedFrom(value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 sm:w-36"
            />
            <BrDateInput
              aria-label="Cadastro até"
              value={createdTo}
              onChange={(value) => {
                setCreatedTo(value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 sm:w-36"
            />
          </>
        )}

        <ResponsibilityFilters
          departments={departments}
          responsibles={responsibles}
          departmentId={departmentId}
          responsibleId={responsibleId}
          onDepartment={(value) => {
            setDepartmentId(value);
            setSelected([]);
            setPage(1);
          }}
          onResponsible={(value) => {
            setResponsibleId(value);
            setSelected([]);
            setPage(1);
          }}
        />

        <div className="relative min-w-0 w-full sm:min-w-[12rem] sm:flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar por nome, e-mail, CPF/CNPJ ou telefone…"
            className="w-full rounded-lg border border-gray-200 py-2 pl-9 pr-3 text-sm"
          />
        </div>
      </div>

      {/* Tabela */}
      <TransferBar
        resource="clients"
        selectedIds={selected}
        departments={departments}
        responsibles={responsibles}
        onClear={() => setSelected([])}
        onDone={() => {
          setSelected([]);
          void load();
        }}
      />

      <div className="min-w-0 overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="bg-gray-50 text-left text-gray-500">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Selecionar todos os clientes da página"
                    checked={
                      !!data?.clients.length &&
                      data.clients.every((c) => selected.includes(c.id))
                    }
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? (data?.clients.map((c) => c.id) ?? [])
                          : [],
                      )
                    }
                  />
                </th>
                <th className="px-4 py-3 font-medium">Cliente</th>
                <th className="px-4 py-3 font-medium">Documento</th>
                <th className="hidden px-4 py-3 font-medium md:table-cell">
                  Contato
                </th>
                <th className="hidden px-4 py-3 font-medium lg:table-cell">
                  Departamento
                </th>
                <th className="px-4 py-3 font-medium">Tipo</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="hidden px-4 py-3 font-medium sm:table-cell">
                  Cadastro
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading && <SkeletonTableRows cols={8} />}
              {!loading && data?.clients.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    Nenhum cliente encontrado com esses filtros.
                  </td>
                </tr>
              )}
              {!loading &&
                data?.clients.map((c) => (
                  <tr key={c.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={`Selecionar ${c.name}`}
                        checked={selected.includes(c.id)}
                        onChange={(e) =>
                          setSelected((cur) =>
                            e.target.checked
                              ? [...cur, c.id]
                              : cur.filter((id) => id !== c.id),
                          )
                        }
                      />
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/painel/clientes/${c.id}`}
                        className="font-medium text-primary-dark hover:underline"
                      >
                        {c.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{clientDoc(c)}</td>
                    <td className="hidden px-4 py-3 text-gray-600 md:table-cell">
                      {clientContact(c)}
                    </td>
                    <td className="hidden px-4 py-3 text-gray-600 lg:table-cell">
                      {c.departmentName || "—"}
                      {c.responsibleLawyerName ? (
                        <span className="block text-xs text-gray-400">
                          {c.responsibleLawyerName}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 text-gray-600">
                        {c.type === "PJ" ? (
                          <Building2 className="w-4 h-4" />
                        ) : (
                          <UserSquare2 className="w-4 h-4" />
                        )}
                        {c.type === "PJ" ? "Jurídica" : "Física"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {c.isActive ? (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                          Ativo
                        </span>
                      ) : (
                        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-500">
                          Inativo
                        </span>
                      )}
                    </td>
                    <td className="hidden px-4 py-3 text-gray-500 sm:table-cell">
                      {formatDate(c.createdAt)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {/* Paginação */}
        {data && data.total > data.pageSize && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-3 text-sm text-gray-500">
            <span>
              {data.total} clientes · página {data.page} de {totalPages}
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

function StatCard({
  label,
  value,
  muted,
}: {
  label: string;
  value: number;
  muted?: boolean;
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
        {label}
      </p>
      <p
        className={`text-2xl font-bold ${muted ? "text-gray-400" : "text-gray-900"}`}
      >
        {value}
      </p>
    </div>
  );
}
