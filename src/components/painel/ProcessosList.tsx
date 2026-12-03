"use client";

import ProcessNumberCopy from "@/components/plano/ProcessNumberCopy";
import { useDebouncedLoad } from "@/hooks/useDebouncedLoad";
import { SkeletonTableRows } from "@/components/ui/Loading";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  Plus,
  ChevronLeft,
  ChevronRight,
  Download,
} from "lucide-react";
import { formatCnj } from "@/lib/processos/cnj";
import { BrDateInput } from "@/components/ui/BrDateInput";
import {
  AREA_LABELS,
  PROCESS_STATUS_LABELS,
  PROCESS_STATUS_CLASS,
  PRIORITY_LABELS,
  PRIORITY_CLASS,
} from "@/lib/processos/labels";
import {
  PROCESS_AREAS,
  PROCESS_STATUSES,
  type ProcessListResult,
} from "@/lib/processos/types";
import { Button } from "@/components/ui/button";
import { FilterSelect } from "@/components/ui/Select";
import { downloadExport } from "@/components/painel/dados/download-export";
import {
  ResponsibilityFilters,
  TransferBar,
  useResponsibilityOptions,
} from "@/components/painel/organizacao/Responsabilidade";

export default function ProcessosList() {
  const [data, setData] = useState<ProcessListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [area, setArea] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  // A5.1A: departamento, responsável e seleção para transferência.
  const [departmentId, setDepartmentId] = useState("");
  const [responsibleId, setResponsibleId] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const { departments, responsibles } = useResponsibilityOptions("processes");
  // Seleção vale só para a página e os filtros atuais.
  useEffect(
    () => setSelected([]),
    [page, area, status, q, createdFrom, createdTo],
  );

  async function handleExport() {
    setExporting(true);
    try {
      const filters: Record<string, unknown> = {};
      if (area) filters.area = area;
      if (status) filters.status = status;
      if (q.trim()) filters.q = q.trim();
      if (createdFrom) filters.createdFrom = createdFrom;
      if (createdTo) filters.createdTo = createdTo;
      const error = await downloadExport("processos", filters);
      if (error) alert(error);
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialArea = params.get("area");
    const initialStatus = params.get("status");
    if (initialArea && PROCESS_AREAS.some((item) => item === initialArea)) {
      setArea(initialArea);
    }
    if (
      initialStatus &&
      PROCESS_STATUSES.some((item) => item === initialStatus)
    ) {
      setStatus(initialStatus);
    }
    setCreatedFrom(params.get("createdFrom") ?? "");
    setCreatedTo(params.get("createdTo") ?? "");
  }, []);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (area) params.set("area", area);
        if (status) params.set("status", status);
        if (q.trim()) params.set("q", q.trim());
        if (createdFrom) params.set("createdFrom", createdFrom);
        if (createdTo) params.set("createdTo", createdTo);
        if (departmentId) params.set("departamentoId", departmentId);
        if (responsibleId) params.set("responsavelId", responsibleId);
        params.set("page", String(page));

        const res = await fetch(`/api/painel/processos?${params.toString()}`, {
          signal,
        });
        if (res.ok && !signal?.aborted) setData(await res.json());
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [
      area,
      status,
      q,
      createdFrom,
      createdTo,
      page,
      departmentId,
      responsibleId,
    ],
  );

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
            <Link href="/painel/processos/novo">
              <Plus className="w-4 h-4" /> Novo processo
            </Link>
          </Button>
        </div>
      </div>

      {data && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Total" value={data.stats.total} />
          <StatCard label="Em andamento" value={data.stats.emAndamento} />
          <StatCard label="Arquivados" value={data.stats.arquivado} muted />
          <StatCard label="Finalizados" value={data.stats.finalizado} muted />
        </div>
      )}

      {/* FQ-009: grid no mobile evita min-width empurrando a página; wrap no sm+ */}
      <div className="grid min-w-0 grid-cols-1 gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:flex sm:flex-wrap sm:items-center">
        <div className="min-w-0 w-full sm:w-44 [&>div]:w-full">
          <FilterSelect
            aria-label="Área do processo"
            placeholder="Todas as áreas"
            value={area}
            onChange={(e) => {
              setArea(e.target.value);
              setPage(1);
            }}
          >
            {PROCESS_AREAS.map((a) => (
              <option key={a} value={a}>
                {AREA_LABELS[a]}
              </option>
            ))}
          </FilterSelect>
        </div>

        <div className="min-w-0 w-full sm:w-44 [&>div]:w-full">
          <FilterSelect
            aria-label="Status do processo"
            placeholder="Todos os status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            {PROCESS_STATUSES.map((s) => (
              <option key={s} value={s}>
                {PROCESS_STATUS_LABELS[s]}
              </option>
            ))}
          </FilterSelect>
        </div>

        <BrDateInput
          aria-label="Cadastro a partir de"
          value={createdFrom}
          onChange={(value) => {
            setCreatedFrom(value);
            setPage(1);
          }}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 sm:w-auto"
        />
        <BrDateInput
          aria-label="Cadastro até"
          value={createdTo}
          onChange={(value) => {
            setCreatedTo(value);
            setPage(1);
          }}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 sm:w-auto"
        />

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
            placeholder="Buscar por número, cliente ou parte contrária…"
            className="w-full rounded-lg border border-gray-200 py-2 pl-9 pr-3 text-sm"
          />
        </div>
      </div>

      <TransferBar
        resource="processes"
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
                    aria-label="Selecionar todos os processos da página"
                    checked={
                      !!data?.processes.length &&
                      data.processes.every((p) => selected.includes(p.id))
                    }
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? (data?.processes.map((p) => p.id) ?? [])
                          : [],
                      )
                    }
                  />
                </th>
                <th className="px-4 py-3 font-medium">Processo</th>
                <th className="px-4 py-3 font-medium">Cliente</th>
                <th className="px-4 py-3 font-medium">Área</th>
                <th className="hidden px-4 py-3 font-medium md:table-cell">
                  Responsável
                </th>
                <th className="hidden px-4 py-3 font-medium lg:table-cell">
                  Departamento
                </th>
                <th className="px-4 py-3 font-medium">Prioridade</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading && <SkeletonTableRows cols={8} />}
              {!loading && data?.processes.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    Nenhum processo encontrado com esses filtros.
                  </td>
                </tr>
              )}
              {!loading &&
                data?.processes.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={`Selecionar o processo ${p.processNumber ? formatCnj(p.processNumber) : p.id}`}
                        checked={selected.includes(p.id)}
                        onChange={(e) =>
                          setSelected((cur) =>
                            e.target.checked
                              ? [...cur, p.id]
                              : cur.filter((id) => id !== p.id),
                          )
                        }
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <Link
                          href={`/painel/processos/${p.id}`}
                          className={
                            p.processNumber
                              ? "font-medium text-primary-dark hover:underline"
                              : "font-medium text-rose-600 hover:underline"
                          }
                        >
                          {p.processNumber
                            ? formatCnj(p.processNumber)
                            : "Aguardando protocolo"}
                        </Link>
                        {p.processNumber ? (
                          <ProcessNumberCopy
                            number={formatCnj(p.processNumber)}
                            iconOnly
                          />
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {p.clientName || "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {AREA_LABELS[p.area] || p.area}
                    </td>
                    <td className="hidden px-4 py-3 text-gray-600 md:table-cell">
                      {p.responsibleLawyerName || "—"}
                    </td>
                    <td className="hidden px-4 py-3 text-gray-600 lg:table-cell">
                      {p.departmentName || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`font-medium ${PRIORITY_CLASS[p.priority] || "text-gray-600"}`}
                      >
                        {PRIORITY_LABELS[p.priority] || p.priority}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${PROCESS_STATUS_CLASS[p.status] || "bg-gray-100 text-gray-600"}`}
                      >
                        {PROCESS_STATUS_LABELS[p.status] || p.status}
                      </span>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {data && data.total > data.pageSize && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-3 text-sm text-gray-500">
            <span>
              {data.total} processos · página {data.page} de {totalPages}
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
