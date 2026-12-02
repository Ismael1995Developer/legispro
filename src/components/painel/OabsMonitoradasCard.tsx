"use client";

/**
 * Bloco A2 — OABs monitoradas do escritório (Configurações → OABs e publicações judiciais).
 *
 * Uma lista só para o DJEN e o SIJ (`MonitoredOab`):
 * - DJEN: liga/desliga por OAB, dentro do limite do plano (o servidor decide);
 * - SIJ: o escritório PEDE o monitoramento; quem cadastra na conta do
 *   fornecedor e confirma a ativação é a plataforma. A tela nunca mostra
 *   "monitorada" antes dessa confirmação.
 * Substitui o antigo cartão do DJEN (lista em `Setting`). Sem OAB cadastrada,
 * nada é consultado (MJ-004).
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Scale, Trash2 } from "lucide-react";
import OabDistribuicao from "@/components/painel/organizacao/OabDistribuicao";
import { useResponsibilityOptions } from "@/components/painel/organizacao/Responsabilidade";
import {
  FONTE_PUBLICACOES_JUDICIAIS,
  SITUACAO_MONITORAMENTO,
  TERMOS,
} from "@/lib/ui/termos-juridicos";

type SijStatus = "NONE" | "REQUESTED" | "REGISTERED" | "ACTIVE" | "SUSPENDED";

interface OabRow {
  id: number;
  uf: string;
  number: string;
  label: string | null;
  djenEnabled: boolean;
  sijStatus: SijStatus;
  /** A5.1B: distribuição. */
  departmentId: number | null;
  defaultResponsibleId: number | null;
  usePrimaryFallback: boolean;
}

interface Activation {
  id: number;
  operation?: string;
  monitoredOabId: number;
  status: string;
  ticketStatus: string;
  slaDueAt: string;
  retro: {
    kind: string;
    months: number;
    status: string;
    summary: unknown;
  } | null;
}

interface Panel {
  oabs: OabRow[];
  djen: { limit: number; enabled: number };
  sijEntitled: boolean;
  activations?: Activation[];
}

const RETRO_LABEL: Record<string, string> = {
  AWAITING_PAYMENT: "retroativo aguardando contratação",
  WAITING_ACTIVATION: "retroativo começa após a ativação",
  QUEUED: "retroativo na fila",
  RUNNING: "retroativo em andamento",
  DONE: "retroativo concluído",
  FAILED: "retroativo com falha (o suporte foi avisado)",
  CANCELLED: "retroativo cancelado",
};

/** Linha de acompanhamento do pedido de ativação (sem dado jurídico). */
export function activationLine(
  a: Activation | undefined,
  sijStatus?: SijStatus,
): string | null {
  if (!a) return null;
  const parts: string[] = [];
  if (a.operation === "DEACTIVATE") {
    return a.status === "OPEN"
      ? "Encerramento do monitoramento em andamento"
      : null;
  }
  if (a.status === "OPEN" && sijStatus === "REGISTERED") {
    const due = new Date(a.slaDueAt).toLocaleString("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    });
    parts.push(`OAB cadastrada: ativação em andamento (até ${due})`);
  } else if (a.status === "OPEN") {
    const due = new Date(a.slaDueAt).toLocaleString("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    });
    parts.push(
      a.ticketStatus === "OPEN"
        ? `Pedido com a equipe: ativação em até 24 h (até ${due})`
        : `Pedido registrado: enviando à equipe (ativação em até 24 h, até ${due})`,
    );
  } else if (a.status === "FAILED") {
    parts.push(
      "A ativação desta OAB não foi confirmada: peça de novo ou fale com o suporte",
    );
  }
  if (a.retro) {
    const summary = a.retro.summary as { created?: number } | null;
    parts.push(
      a.retro.status === "DONE" && summary
        ? `retroativo concluído: ${summary.created ?? 0} publicação(ões) importada(s)`
        : (RETRO_LABEL[a.retro.status] ?? a.retro.status),
    );
  }
  return parts.length ? parts.join(" · ") : null;
}

/** Rótulo visível da situação do monitoramento (`sijStatus`, nome técnico). */
export const SIJ_LABEL: Record<SijStatus, string> = SITUACAO_MONITORAMENTO;

const SIJ_TONE: Record<SijStatus, string> = {
  NONE: "bg-gray-100 text-gray-600",
  REQUESTED: "bg-amber-50 text-amber-800",
  REGISTERED: "bg-amber-50 text-amber-800",
  ACTIVE: "bg-emerald-50 text-emerald-800",
  SUSPENDED: "bg-gray-100 text-gray-600",
};

type Msg = { ok: boolean; text: string } | null;

async function call(
  url: string,
  method: string,
  body?: unknown,
): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, data };
}

export default function OabsMonitoradasCard() {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [numero, setNumero] = useState("");
  const [uf, setUf] = useState("");
  const [label, setLabel] = useState("");
  const [comDjen, setComDjen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [offer, setOffer] = useState<string | null>(null);
  const [retroOnRequest, setRetroOnRequest] = useState(false);

  // A5.1B: departamentos e responsáveis para a distribuição por OAB.
  const organizacao = useResponsibilityOptions("processes");
  const load = useCallback(async () => {
    const { ok, data } = await call("/api/painel/integracoes/oabs", "GET");
    if (ok) setPanel(data as unknown as Panel);
    else
      setMsg({ ok: false, text: String(data.error ?? "Falha ao carregar.") });
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function run(
    action: () => Promise<{ ok: boolean; data: Record<string, unknown> }>,
    success: string,
  ) {
    setBusy(true);
    setMsg(null);
    setOffer(null);
    try {
      const { ok, data } = await action();
      if (!ok && typeof data.offer === "string") setOffer(data.offer);
      setMsg(
        ok
          ? { ok: true, text: success }
          : {
              ok: false,
              text: String(data.error ?? "Não foi possível concluir."),
            },
      );
      await load();
      return ok;
    } finally {
      setBusy(false);
    }
  }

  async function add() {
    const n = numero.replace(/\D/g, "");
    const u = uf.trim().toUpperCase();
    if (!n || u.length !== 2) {
      setMsg({ ok: false, text: "Informe o número e a UF da OAB." });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const created = await call("/api/painel/integracoes/oabs", "POST", {
        uf: u,
        number: n,
        label: label.trim() || null,
      });
      if (!created.ok) {
        setMsg({
          ok: false,
          text: String(created.data.error ?? "Não foi possível cadastrar."),
        });
        return;
      }
      setNumero("");
      setUf("");
      setLabel("");
      let text = "OAB cadastrada.";
      if (comDjen) {
        const id = (created.data.oab as { id: number }).id;
        const djen = await call(`/api/painel/integracoes/oabs/${id}`, "PATCH", {
          djenEnabled: true,
        });
        // A OAB fica cadastrada mesmo se o DJEN passar do limite.
        if (!djen.ok) {
          text = `OAB cadastrada, mas sem consulta de publicações judiciais: ${String(djen.data.error ?? "limite do plano")}`;
        }
      }
      setMsg({ ok: true, text });
      await load();
    } finally {
      setBusy(false);
    }
  }

  const toggleDjen = (row: OabRow) =>
    run(
      () =>
        call(`/api/painel/integracoes/oabs/${row.id}`, "PATCH", {
          djenEnabled: !row.djenEnabled,
        }),
      row.djenEnabled
        ? "Publicações judiciais desligadas para esta OAB."
        : "Publicações judiciais ligadas para esta OAB.",
    );

  const requestSij = (row: OabRow) =>
    run(
      () =>
        call(`/api/painel/integracoes/oabs/${row.id}/sij`, "POST", {
          retro: retroOnRequest,
        }),
      "Pedido enviado. A ativação é feita em até 24 horas; a OAB passa a ser monitorada depois da confirmação.",
    );

  const remove = (row: OabRow) => {
    if (!window.confirm(`Remover a OAB ${row.number}/${row.uf}?`)) return;
    void run(
      () => call(`/api/painel/integracoes/oabs/${row.id}`, "DELETE"),
      "OAB removida.",
    );
  };

  const djenFull = panel ? panel.djen.enabled >= panel.djen.limit : false;

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4">
      <div className="flex items-start gap-3">
        <span className="p-2 rounded-lg bg-emerald-100 text-emerald-700 shrink-0">
          <Scale className="w-4 h-4" aria-hidden="true" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-900">OABs monitoradas</p>
          <p className="text-xs text-gray-500">
            A mesma lista serve para as {TERMOS.publicacoes.toLowerCase()}{" "}
            (incluídas no plano) e para o {TERMOS.monitoramento.toLowerCase()}{" "}
            (contratado). Sem OAB cadastrada, nada é consultado.
          </p>
          {panel ? (
            <ul className="mt-2 flex flex-wrap gap-2 text-xs">
              <li className="rounded-full bg-gray-50 px-2.5 py-1 text-gray-700 ring-1 ring-gray-200">
                {TERMOS.publicacoes}: {panel.djen.enabled} de {panel.djen.limit}{" "}
                OAB{panel.djen.limit === 1 ? "" : "s"} do plano
              </li>
              <li
                className={`rounded-full px-2.5 py-1 ring-1 ${
                  panel.sijEntitled
                    ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                    : "bg-gray-50 text-gray-600 ring-gray-200"
                }`}
              >
                {TERMOS.monitoramento}:{" "}
                {panel.sijEntitled ? "contratado" : "não incluído no plano"}
              </li>
            </ul>
          ) : null}
        </div>
      </div>

      {panel && panel.oabs.length > 0 ? (
        <ul className="mt-3 divide-y divide-gray-100 rounded-lg border border-gray-200">
          {panel.oabs.map((row) => {
            const sijBusy = ["REQUESTED", "REGISTERED", "ACTIVE"].includes(
              row.sijStatus,
            );
            const canRequest =
              panel.sijEntitled &&
              (row.sijStatus === "NONE" || row.sijStatus === "SUSPENDED");
            return (
              <li
                key={row.id}
                className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm"
              >
                <span className="flex-1 min-w-[10rem] text-gray-800">
                  OAB {row.number}/{row.uf}
                  {row.label ? (
                    <span className="text-gray-500"> · {row.label}</span>
                  ) : null}
                </span>
                <button
                  type="button"
                  onClick={() => void toggleDjen(row)}
                  disabled={busy || (!row.djenEnabled && djenFull)}
                  aria-pressed={row.djenEnabled}
                  title={
                    !row.djenEnabled && djenFull
                      ? "Limite de OABs das publicações judiciais atingido"
                      : undefined
                  }
                  className={`rounded-full px-2.5 py-1 text-xs font-medium disabled:opacity-50 ${
                    row.djenEnabled
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-gray-100 text-gray-600"
                  }`}
                >
                  Publicações {row.djenEnabled ? "ligadas" : "desligadas"}
                </button>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs ${SIJ_TONE[row.sijStatus]}`}
                >
                  {SIJ_LABEL[row.sijStatus]}
                </span>
                {(() => {
                  const line = activationLine(
                    panel.activations?.find((a) => a.monitoredOabId === row.id),
                    row.sijStatus,
                  );
                  return line ? (
                    <span className="basis-full text-xs text-gray-500">
                      {line}
                    </span>
                  ) : null;
                })()}
                {canRequest ? (
                  <button
                    type="button"
                    onClick={() => void requestSij(row)}
                    disabled={busy}
                    className="rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    Pedir monitoramento
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => remove(row)}
                  disabled={busy || sijBusy}
                  aria-label={`Remover OAB ${row.number}/${row.uf}`}
                  title={
                    sijBusy
                      ? "Com monitoramento pedido ou ativo, peça a suspensão ao suporte antes de remover"
                      : undefined
                  }
                  className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-40"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
                <OabDistribuicao
                  oabId={row.id}
                  label={`OAB ${row.number}/${row.uf}`}
                  value={{
                    departmentId: row.departmentId ?? null,
                    defaultResponsibleId: row.defaultResponsibleId ?? null,
                    usePrimaryFallback: row.usePrimaryFallback ?? true,
                  }}
                  departments={organizacao.departments}
                  responsibles={organizacao.responsibles}
                  onSaved={() => void load()}
                />
              </li>
            );
          })}
        </ul>
      ) : panel ? (
        <p className="mt-3 text-xs text-gray-500">Nenhuma OAB cadastrada.</p>
      ) : null}

      {djenFull ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <span className="flex-1">
            Você chegou ao limite de OABs das publicações judiciais do plano.
            Cada OAB adicional soma +1 (até 5 por escritório).
          </span>
          <Link
            href="/painel/configuracoes/upgrade-extras"
            className="rounded-lg bg-primary px-3 py-1.5 font-semibold text-white hover:opacity-90"
          >
            Contratar OAB adicional
          </Link>
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div>
          <label
            htmlFor="oab-numero"
            className="block text-xs text-gray-500 mb-1"
          >
            Número OAB
          </label>
          <input
            id="oab-numero"
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
            inputMode="numeric"
            placeholder="Ex.: 123456"
            className="w-32 px-3 py-2 rounded-lg border border-gray-200 text-sm"
          />
        </div>
        <div>
          <label htmlFor="oab-uf" className="block text-xs text-gray-500 mb-1">
            UF
          </label>
          <input
            id="oab-uf"
            value={uf}
            onChange={(e) => setUf(e.target.value.toUpperCase())}
            maxLength={2}
            placeholder="RS"
            className="w-16 px-3 py-2 rounded-lg border border-gray-200 text-sm"
          />
        </div>
        <div>
          <label
            htmlFor="oab-label"
            className="block text-xs text-gray-500 mb-1"
          >
            Titular (opcional)
          </label>
          <input
            id="oab-label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={120}
            className="w-48 px-3 py-2 rounded-lg border border-gray-200 text-sm"
          />
        </div>
        <label className="flex items-center gap-1.5 pb-2 text-xs text-gray-700">
          <input
            type="checkbox"
            checked={comDjen}
            onChange={(e) => setComDjen(e.target.checked)}
          />
          Consultar publicações judiciais
        </label>
        <button
          type="button"
          onClick={() => void add()}
          disabled={busy}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark disabled:opacity-50"
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> Adicionar OAB
        </button>
      </div>
      <p className="mt-2 text-xs text-gray-500">
        A OAB identifica as comunicações do escritório; ela não dá acesso a
        processos sigilosos nem a processos de terceiros. Fonte das publicações
        judiciais: {FONTE_PUBLICACOES_JUDICIAIS}.
      </p>
      {panel?.sijEntitled ? (
        <label className="mt-3 flex items-center gap-2 text-xs text-gray-700">
          <input
            type="checkbox"
            checked={retroOnRequest}
            onChange={(e) => setRetroOnRequest(e.target.checked)}
          />
          Ao pedir o monitoramento, incluir a busca retroativa (período definido
          no seu plano; a primeira OAB do escritório é gratuita)
        </label>
      ) : null}
      {offer ? (
        <p className="mt-2 text-xs">
          <Link href={offer} className="font-semibold text-primary underline">
            Ver opções de contratação
          </Link>
        </p>
      ) : null}
      {msg ? (
        <p
          role={msg.ok ? "status" : "alert"}
          className={`text-xs mt-2 ${msg.ok ? "text-emerald-600" : "text-red-700"}`}
        >
          {msg.text}
        </p>
      ) : null}
    </div>
  );
}
