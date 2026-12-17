"use client";

/**
 * Histórico das atualizações do monitoramento: situação em selo, filtros por
 * situação e origem, paginação e detalhes de cada execução (só o que já é
 * gravado; mensagens de falha técnicas viram texto simples).
 */

import { useCallback, useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  History,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateBR, formatDateTimeBR } from "@/lib/datas";
import { mensagemFalhaMonitoramento } from "@/lib/ui/termos-juridicos";
import { runDuration, runOrigin, runStatus, type Run } from "./model";

const PAGE_SIZE = 10;

const selectClass =
  "min-h-11 rounded-lg border border-gray-300 bg-white pl-3 pr-9 text-sm text-gray-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30";

interface Page {
  runs: Run[];
  total: number;
  page: number;
  pageSize: number;
}

function StatusBadge({ status }: { status: string }) {
  const view = runStatus(status);
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${view.className}`}
    >
      {view.label}
    </span>
  );
}

function failureText(run: Run): string | null {
  if (run.status !== "FAILED" && run.status !== "PARTIAL") {
    return run.errorMessage;
  }
  if (run.errorCode) return mensagemFalhaMonitoramento(run.errorCode);
  return run.errorMessage;
}

const COUNTS: Array<{ key: keyof Run; label: string }> = [
  { key: "fetched", label: "Lidas" },
  { key: "created", label: "Novas" },
  { key: "updated", label: "Atualizadas" },
  { key: "skipped", label: "Ignoradas" },
  { key: "linked", label: "Vinculadas a processos" },
  { key: "suggested", label: "Sugestões criadas" },
  { key: "applied", label: "Movidas automaticamente" },
];

function RunDetails({ run, id }: { run: Run; id: string }) {
  const failure = failureText(run);
  const duration = runDuration(run);
  return (
    <div
      id={id}
      className="space-y-3 bg-gray-50 px-4 py-3 text-xs text-gray-700"
    >
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <dt className="font-semibold text-gray-600">Origem</dt>
          <dd>{runOrigin(run)}</dd>
        </div>
        <div>
          <dt className="font-semibold text-gray-600">Início / fim</dt>
          <dd>
            {formatDateTimeBR(run.startedAt)} →{" "}
            {run.finishedAt ? formatDateTimeBR(run.finishedAt) : "em andamento"}
            {duration ? ` (${duration})` : ""}
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-gray-600">Período consultado</dt>
          <dd>
            {run.windowFrom || run.windowTo
              ? `${formatDateBR(run.windowFrom)} a ${formatDateBR(run.windowTo)}`
              : "—"}
          </dd>
        </div>
      </dl>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {COUNTS.map(({ key, label }) => (
          <div
            key={key}
            className="rounded-lg border border-gray-200 bg-white p-2"
          >
            <dt className="text-[11px] text-gray-600">{label}</dt>
            <dd className="text-sm font-bold text-gray-900">
              {(run[key] as number | undefined) ?? 0}
            </dd>
          </div>
        ))}
      </dl>
      {failure && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-800">
          {failure}
        </p>
      )}
    </div>
  );
}

export default function Historico({ refreshKey }: { refreshKey: number }) {
  const [status, setStatus] = useState("");
  const [trigger, setTrigger] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(PAGE_SIZE),
    });
    if (status) params.set("status", status);
    if (trigger) params.set("trigger", trigger);
    try {
      const res = await fetch(
        `/api/painel/integracoes/sij/execucoes?${params}`,
        {
          cache: "no-store",
        },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error ?? "Não foi possível carregar o histórico.");
        return;
      }
      setData(body as Page);
    } catch {
      setError("Erro de rede ao carregar o histórico.");
    } finally {
      setLoading(false);
    }
  }, [page, status, trigger]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <section
      aria-labelledby="historico-titulo"
      className="rounded-xl border border-gray-200 bg-white"
    >
      <div className="flex flex-col gap-3 border-b border-gray-100 p-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h2
            id="historico-titulo"
            className="flex items-center gap-2 text-sm font-bold text-gray-900"
          >
            <History className="h-4 w-4 text-primary" aria-hidden />
            Histórico de atualizações
          </h2>
          <p className="mt-0.5 text-xs text-gray-600">
            {data ? `${data.total} execução(ões)` : "Carregando…"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label>
            <span className="sr-only">Filtrar por situação</span>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className={selectClass}
            >
              <option value="">Todas as situações</option>
              <option value="OK">Concluída</option>
              <option value="PARTIAL">Parcial</option>
              <option value="FAILED">Falhou</option>
              <option value="RUNNING">Em andamento</option>
            </select>
          </label>
          <label>
            <span className="sr-only">Filtrar por origem</span>
            <select
              value={trigger}
              onChange={(e) => {
                setTrigger(e.target.value);
                setPage(1);
              }}
              className={selectClass}
            >
              <option value="">Todas as origens</option>
              <option value="CRON">Automática</option>
              <option value="MANUAL">Manual</option>
            </select>
          </label>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => void load()}
            aria-label="Recarregar histórico"
            className="min-h-11 min-w-11"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? "motion-safe:animate-spin" : ""}`}
              aria-hidden
            />
          </Button>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="m-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
        >
          {error}
        </p>
      )}

      {loading && !data ? (
        <ul
          aria-busy="true"
          aria-label="Carregando histórico"
          className="divide-y divide-gray-100"
        >
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i} className="flex items-center gap-3 px-4 py-4">
              <span className="h-4 w-32 rounded bg-gray-200 motion-safe:animate-pulse" />
              <span className="h-4 w-20 rounded-full bg-gray-200 motion-safe:animate-pulse" />
              <span className="ml-auto h-4 w-24 rounded bg-gray-200 motion-safe:animate-pulse" />
            </li>
          ))}
        </ul>
      ) : data && data.runs.length === 0 ? (
        <p className="p-6 text-center text-sm text-gray-600">
          {status || trigger
            ? "Nenhuma execução com esses filtros."
            : "Nenhuma atualização ainda. A primeira aparece aqui assim que o monitoramento rodar."}
        </p>
      ) : (
        <ul
          className={`divide-y divide-gray-100 transition-opacity ${loading ? "opacity-60" : ""}`}
        >
          {data?.runs.map((run) => {
            const expanded = open === run.id;
            const detailsId = `execucao-${run.id}`;
            return (
              <li key={run.id}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={detailsId}
                  onClick={() => setOpen(expanded ? null : run.id)}
                  className="grid min-h-11 w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3 text-left text-sm transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary md:grid-cols-[11rem_7rem_1fr_auto]"
                >
                  <span className="font-semibold text-gray-900">
                    {formatDateTimeBR(run.startedAt)}
                  </span>
                  <span className="justify-self-end md:justify-self-start">
                    <StatusBadge status={run.status} />
                  </span>
                  <span className="text-xs text-gray-600">
                    {runOrigin(run)} · {run.fetched} lidas · {run.created} novas
                    · {run.linked} vinculadas · {run.suggested} sugestões ·{" "}
                    {run.applied} movidas
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 justify-self-end text-gray-500 transition-transform ${expanded ? "rotate-180" : ""}`}
                    aria-hidden
                  />
                </button>
                {expanded && <RunDetails run={run} id={detailsId} />}
              </li>
            );
          })}
        </ul>
      )}

      {data && data.total > data.pageSize && (
        <nav
          aria-label="Paginação do histórico"
          className="flex items-center justify-between gap-2 border-t border-gray-100 p-3 text-sm text-gray-700"
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1 || loading}
            leftIcon={<ChevronLeft className="h-4 w-4" />}
            className="min-h-11"
          >
            Anterior
          </Button>
          <span aria-live="polite">
            Página {page} de {pages}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setPage((p) => Math.min(pages, p + 1))}
            disabled={page >= pages || loading}
            rightIcon={<ChevronRight className="h-4 w-4" />}
            className="min-h-11"
          >
            Próxima
          </Button>
        </nav>
      )}
    </section>
  );
}
