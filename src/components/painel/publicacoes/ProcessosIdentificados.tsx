"use client";

/**
 * Etapa 3B (A4) — "Processos identificados": números de processo que
 * aparecem nas comunicações recebidas pelo monitoramento jurídico e ainda
 * não estão cadastrados no escritório. Nada é cadastrado sozinho: "Revisar e
 * cadastrar" abre o formulário de processo (A3) com o CNJ.
 */

import {
  useResponsibilityOptions,
  type DepartmentOption,
} from "@/components/painel/organizacao/Responsabilidade";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Lock, Plus, RotateCcw, Link2, EyeOff, Loader2 } from "lucide-react";
import { formatDateBR, formatInstantDateBR } from "@/lib/datas";
import { TERMOS } from "@/lib/ui/termos-juridicos";
import type { DiscoveryDTO, DiscoveryStatus } from "@/lib/processos/discovery";
import { ProcessLinker } from "./CaixaPublicacoes";
import { ProcessIdentity } from "@/components/painel/identificacao/ProcessIdentity";

interface ListResponse {
  items: DiscoveryDTO[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<DiscoveryStatus, number>;
}

const TABS: Array<{ key: DiscoveryStatus; label: string }> = [
  { key: "PENDENTE", label: "Pendentes" },
  { key: "CADASTRADO", label: "Cadastrados" },
  { key: "IGNORADO", label: "Ignorados" },
];

const STATUS_LABEL: Record<DiscoveryStatus, string> = {
  PENDENTE: "Pendente",
  CADASTRADO: "Cadastrado",
  IGNORADO: "Ignorado",
};

export default function ProcessosIdentificados() {
  const [tab, setTab] = useState<DiscoveryStatus>("PENDENTE");
  // A5.1B: departamentos para decidir o destino de sugestões em revisão.
  const { departments } = useResponsibilityOptions("processes");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/painel/processos-identificados?status=${tab}&page=${page}`,
      );
      if (!res.ok) throw new Error();
      setData(await res.json());
      setLoadError(null);
    } catch {
      setLoadError("Não foi possível carregar os processos identificados.");
    } finally {
      setLoading(false);
    }
  }, [tab, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="border-b border-gray-100 px-4 py-3">
        <h2 className="text-sm font-semibold text-gray-900">
          Processos identificados
        </h2>
        <p className="mt-0.5 text-xs text-gray-500">
          Números de processo que aparecem nas comunicações recebidas pelo{" "}
          {TERMOS.monitoramento.toLowerCase()} e ainda não estão cadastrados.
          Nada é cadastrado sem a sua revisão, e nenhum prazo é criado.
        </p>
        <div className="mt-2 flex flex-wrap gap-1" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => {
                setTab(t.key);
                setPage(1);
              }}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                tab === t.key
                  ? "bg-primary text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {t.label}
              {data ? ` (${data.counts[t.key]})` : ""}
            </button>
          ))}
        </div>
      </div>

      {loadError ? (
        <p className="px-4 py-6 text-sm text-rose-700">{loadError}</p>
      ) : loading && !data ? (
        <p className="flex items-center gap-2 px-4 py-6 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Procurando processos nas
          comunicações recebidas…
        </p>
      ) : !data || data.items.length === 0 ? (
        <p className="px-4 py-6 text-sm text-gray-500">
          {tab === "PENDENTE"
            ? "Nenhum processo novo nas comunicações recebidas."
            : tab === "CADASTRADO"
              ? "Nenhum processo identificado foi cadastrado ainda."
              : "Nenhuma sugestão ignorada."}
        </p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {data.items.map((item) => (
            <DiscoveryItem
              key={item.id}
              item={item}
              departments={departments}
              onChanged={load}
            />
          ))}
        </ul>
      )}

      {data && pages > 1 && (
        <div className="flex items-center justify-between border-t border-gray-100 px-4 py-2 text-xs text-gray-500">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="disabled:opacity-40"
          >
            Anterior
          </button>
          <span>
            Página {page} de {pages}
          </span>
          <button
            type="button"
            disabled={page >= pages}
            onClick={() => setPage((p) => p + 1)}
            className="disabled:opacity-40"
          >
            Próxima
          </button>
        </div>
      )}
    </section>
  );
}

function DiscoveryItem({
  item,
  departments,
  onChanged,
}: {
  item: DiscoveryDTO;
  departments: DepartmentOption[];
  onChanged: () => void;
}) {
  const [linking, setLinking] = useState(false);
  const [routeTo, setRouteTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/painel/processos-identificados/${item.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Não foi possível concluir. Tente de novo.");
        return;
      }
      setLinking(false);
      onChanged();
    } catch {
      setError("Erro de rede. Tente de novo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="px-4 py-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          {/* Descoberto só pelo CNJ das comunicações: sem processo, sem cliente. */}
          <ProcessIdentity
            clientName={null}
            processNumber={item.processNumber}
            numberClassName="text-sm text-gray-700"
          />
          <p className="text-xs text-gray-600">
            {[
              item.tribunal
                ? `${item.tribunal}${item.tribunalFromNumber ? " (pelo número)" : ""}`
                : null,
              item.classe,
            ]
              .filter(Boolean)
              .join(" · ") || "Tribunal e classe não informados"}
          </p>
          <p className="text-xs text-gray-500">
            {item.communications} comunicaç
            {item.communications === 1 ? "ão" : "ões"}
            {item.lastAvailableAt
              ? ` · última em ${formatDateBR(item.lastAvailableAt)}`
              : ""}
            {` · identificado em ${formatInstantDateBR(item.firstSeenAt)}`}
          </p>
          {/* A5.1B: destino pela OAB que originou as comunicações. */}
          {item.routing === "REVISAO" ? (
            <p className="mt-0.5 text-xs font-medium text-amber-800">
              Em revisão: comunicações de OABs de departamentos diferentes.
            </p>
          ) : item.departmentName ? (
            <p className="mt-0.5 text-xs text-gray-600">
              Departamento: {item.departmentName}
              {item.routing === "MANUAL" ? " (definido manualmente)" : ""}
            </p>
          ) : null}
          {item.hasSigilosa && (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-gray-600">
              <Lock className="h-3 w-3" /> Há comunicação sigilosa: o conteúdo
              só pode ser consultado no tribunal.
            </p>
          )}
        </div>
        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
          {STATUS_LABEL[item.status]}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap gap-3 text-xs">
        {item.status === "PENDENTE" && (
          <>
            <Link
              href={`/painel/processos/novo?cnj=${item.processNumber}`}
              className="inline-flex items-center gap-1 font-medium text-primary-dark hover:underline"
            >
              <Plus className="h-3.5 w-3.5" /> Revisar e cadastrar
            </Link>
            <button
              type="button"
              onClick={() => setLinking((v) => !v)}
              className="inline-flex items-center gap-1 font-medium text-primary-dark hover:underline"
            >
              <Link2 className="h-3.5 w-3.5" /> Vincular a processo existente
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => act({ action: "ignore" })}
              className="inline-flex items-center gap-1 text-gray-500 hover:text-gray-800 disabled:opacity-50"
            >
              <EyeOff className="h-3.5 w-3.5" /> Ignorar
            </button>
          </>
        )}
        {item.status === "IGNORADO" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => act({ action: "restore" })}
            className="inline-flex items-center gap-1 font-medium text-primary-dark hover:underline disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Restaurar sugestão
          </button>
        )}
        {item.status === "CADASTRADO" && item.processId && (
          <Link
            href={`/painel/processos/${item.processId}`}
            className="font-medium text-primary-dark hover:underline"
          >
            Abrir processo
          </Link>
        )}
      </div>

      {item.routing === "REVISAO" && item.status === "PENDENTE" && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <label htmlFor={`rota-${item.id}`} className="text-gray-600">
            Definir destino
          </label>
          <select
            id={`rota-${item.id}`}
            value={routeTo}
            onChange={(e) => setRouteTo(e.target.value)}
            className="rounded-lg border border-gray-200 px-2 py-1"
          >
            <option value="">Escolha o departamento</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy || !routeTo}
            onClick={() =>
              act({ action: "route", departmentId: Number(routeTo) })
            }
            className="rounded-lg border border-gray-200 px-2 py-1 font-medium text-primary-dark hover:bg-gray-50 disabled:opacity-50"
          >
            Confirmar destino
          </button>
        </div>
      )}
      {linking && (
        <ProcessLinker
          initialQuery=""
          busy={busy}
          onPick={(processId) => act({ action: "link", processId })}
        />
      )}
      {error && <p className="mt-2 text-xs text-rose-700">{error}</p>}
    </li>
  );
}
