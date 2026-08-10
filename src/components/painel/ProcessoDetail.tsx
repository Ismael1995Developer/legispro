"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Pencil,
  Archive,
  Trash2,
  Loader2,
  Scale,
} from "lucide-react";
import { formatCnj } from "@/lib/processos/cnj";
import {
  AREA_LABELS,
  PROCESS_STATUS_LABELS,
  PROCESS_STATUS_CLASS,
  PRIORITY_LABELS,
  PRIORITY_CLASS,
} from "@/lib/processos/labels";
import type { ProcessDetailDTO, ProcessDTO } from "@/lib/processos/types";
import ProcessoDeadlines from "./ProcessoDeadlines";
import ProcessoHearings from "./ProcessoHearings";
import AcordosList from "./AcordosList";
import { TagBadge } from "./TagPicker";
import ProcessoHonorarios from "./ProcessoHonorarios";
import ProcessoSucumbencia from "./ProcessoSucumbencia";
import ProcessoParceiros from "./ProcessoParceiros";
import { BRAZILIAN_STATES } from "@/data/br-locations";

function formatMoney(v: number | null): string | null {
  return v != null
    ? v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
    : null;
}

export default function ProcessoDetail({ processId }: { processId: number }) {
  const router = useRouter();
  const [p, setP] = useState<ProcessDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/painel/processos/${processId}`);
      if (res.status === 404) {
        setNotFound(true);
        return;
      }
      if (res.ok) setP((await res.json()).process);
    } finally {
      setLoading(false);
    }
  }, [processId]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleArchive = async () => {
    if (!p) return;
    const next = p.status === "arquivado" ? "em_andamento" : "arquivado";
    setBusy(true);
    try {
      const res = await fetch(`/api/painel/processos/${processId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (res.ok) {
        const { process } = (await res.json()) as { process: ProcessDTO };
        setP((prev) => (prev ? { ...prev, ...process } : prev));
      } else {
        alert("Não foi possível atualizar o status do processo.");
      }
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!p) return;
    if (
      !confirm(
        `Excluir o processo ${formatCnj(p.processNumber)} e todos os seus prazos e audiências? Esta ação não pode ser desfeita.`,
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/painel/processos/${processId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        router.push("/painel/processos");
        router.refresh();
      } else if (res.status === 403) {
        alert("Apenas administradores podem excluir processos.");
      } else {
        alert("Não foi possível excluir o processo.");
      }
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-gray-400 py-20 justify-center">
        <Loader2 className="w-5 h-5 animate-spin" /> Carregando processo…
      </div>
    );
  }

  if (notFound || !p) {
    return (
      <div className="text-center py-20">
        <p className="text-gray-500">Processo não encontrado.</p>
        <Link
          href="/painel/processos"
          className="text-primary-dark hover:underline text-sm"
        >
          Voltar para a lista
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <Link
        href="/painel/processos"
        className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700"
      >
        <ArrowLeft className="w-4 h-4" /> Processos
      </Link>

      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-primary" />
            <h1 className="text-xl font-bold text-gray-900">
              {formatCnj(p.processNumber)}
            </h1>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-medium ${PROCESS_STATUS_CLASS[p.status] || "bg-gray-100 text-gray-600"}`}
            >
              {PROCESS_STATUS_LABELS[p.status] || p.status}
            </span>
            {(p.tags ?? []).map((tag) => (
              <TagBadge key={tag.id} tag={tag} />
            ))}
          </div>
          <p className="text-sm text-gray-500 mt-1">
            {AREA_LABELS[p.area] || p.area}
            {p.clientId ? (
              <>
                {" · "}
                <Link
                  href={`/painel/clientes/${p.clientId}`}
                  className="text-primary-dark hover:underline"
                >
                  {p.clientName || `Cliente #${p.clientId}`}
                </Link>
              </>
            ) : null}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/painel/processos/${processId}/editar`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark transition-colors"
          >
            <Pencil className="w-4 h-4" /> Editar
          </Link>
          <button
            onClick={toggleArchive}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark transition-colors disabled:opacity-50"
          >
            <Archive className="w-4 h-4" />
            {p.status === "arquivado" ? "Reativar" : "Arquivar"}
          </button>
          <button
            onClick={remove}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark transition-colors disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" /> Excluir
          </button>
        </div>
      </div>

      {/* Ficha */}
      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
          <Item label="Número interno" value={p.internalNumber} />
          <Item
            label="Prioridade"
            value={PRIORITY_LABELS[p.priority] || p.priority}
            valueClass={PRIORITY_CLASS[p.priority]}
          />
          <Item label="Responsável" value={p.responsibleLawyerName ?? null} />
          <Item label="Vara / Tribunal" value={p.court} />
          <Item
            label="Estado (UF)"
            value={
              p.state
                ? (BRAZILIAN_STATES.find((s) => s.code === p.state)?.name ??
                  p.state)
                : null
            }
          />
          <Item label="Comarca" value={p.district} />
          <Item label="Valor da causa" value={formatMoney(p.claimValue)} />
          <Item
            label="Partes contrárias (réus)"
            value={
              p.adverseParties && p.adverseParties.length > 0
                ? p.adverseParties.map((a) => a.name).join(", ")
                : p.opposingParty
            }
          />
          <Item label="Descrição / objeto" value={p.description} wide />
          <Item label="Observações internas" value={p.notes} wide />
        </dl>
      </div>

      <ProcessoDeadlines processId={processId} initial={p.deadlines} />
      <ProcessoHearings processId={processId} initial={p.hearings} />

      <ProcessoHonorarios processId={processId} clientId={p.clientId} />
      <ProcessoSucumbencia processId={processId} />
      <ProcessoParceiros processId={processId} />

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-gray-900">
            Acordos vinculados
          </h2>
          <Link
            href={`/painel/acordos/novo?clienteId=${p.clientId}`}
            className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
          >
            Novo acordo
          </Link>
        </div>
        <AcordosList processId={processId} />
      </section>
    </div>
  );
}

function Item({
  label,
  value,
  wide,
  valueClass,
}: {
  label: string;
  value: string | null;
  wide?: boolean;
  valueClass?: string;
}) {
  if (!value) return null;
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <dt className="text-xs font-medium text-gray-400 uppercase tracking-wide">
        {label}
      </dt>
      <dd
        className={`text-sm whitespace-pre-wrap ${valueClass || "text-gray-800"}`}
      >
        {value}
      </dd>
    </div>
  );
}
