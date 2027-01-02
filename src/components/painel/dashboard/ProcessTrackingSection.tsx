"use client";

/**
 * Dashboard — "Acompanhamento processual". Definição de cada número em
 * docs/legispro/DASHBOARD_ACOMPANHAMENTO_PROCESSUAL.md. Cartão com valor
 * nulo (sem permissão, ou sem o monitoramento avançado) não aparece.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  FileText,
  Gavel,
  Handshake,
  Inbox,
  RefreshCw,
  Scale,
  Timer,
  Workflow,
} from "lucide-react";
import { Select } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Loading";
import { formatDateTimeBR } from "@/lib/datas";
import type { ProcessTracking } from "@/lib/dashboard/processual-repository";
import {
  readPreferredArea,
  savePreferredArea,
} from "@/lib/acoes/pipeline-preference";
import type { DashboardPeriodValue } from "./DashboardPeriodFilter";

/** Só áreas com fluxo próprio em Ações: nas demais, sugestões e movimentos
 * caem no fluxo Geral e o filtro mostraria zero. */
const AREAS = [
  { value: "", label: "Todas as áreas" },
  { value: "trabalhista", label: "Trabalhista" },
  { value: "previdenciario", label: "Previdenciário" },
  { value: "familia", label: "Família" },
  { value: "civil", label: "Cível" },
  { value: "criminal", label: "Criminal" },
];

const SYNC_STATUS: Record<string, string> = {
  OK: "concluída",
  PARTIAL: "parcial",
  FAILED: "falhou",
  RUNNING: "em andamento",
};

type CountKey = Exclude<keyof ProcessTracking, "monitoring" | "lastSync">;

interface Card {
  key: CountKey;
  label: string;
  title: string;
  href: string;
  icon: typeof Scale;
  /** Conta o que ocorreu no período (os demais são a situação de agora). */
  activity?: boolean;
}

const CARDS: Card[] = [
  {
    key: "processosAtivos",
    label: "Processos ativos",
    title: "Processos em andamento",
    href: "/painel/processos?status=em_andamento",
    icon: Scale,
  },
  {
    key: "novasPublicacoes",
    label: "Novas publicações",
    title: "Publicações recebidas pelo monitoramento",
    href: "/painel/atualizacoes",
    icon: FileText,
    activity: true,
  },
  {
    key: "publicacoesAbertas",
    label: "Publicações a tratar",
    title: "Publicações ainda na caixa, não tratadas",
    href: "/painel/atualizacoes",
    icon: Inbox,
  },
  {
    key: "sugestoesPendentes",
    label: "Movimentações pendentes",
    title: "Sugestões de etapa aguardando decisão",
    href: "/painel/atualizacoes",
    icon: Workflow,
  },
  {
    key: "movidasAutomaticamente",
    label: "Movidas automaticamente",
    title: "Ações movidas por regra automática e não desfeitas",
    href: "/painel/atualizacoes",
    icon: Gavel,
    activity: true,
  },
  {
    key: "acordosAtivos",
    label: "Acordos em andamento",
    title: "Acordos com parcela em aberto",
    href: "/painel/acordos",
    icon: Handshake,
  },
  {
    key: "parcelasAVencer",
    label: "Parcelas a vencer (30 dias)",
    title: "Parcelas de acordo em aberto que vencem nos próximos 30 dias",
    href: "/painel/acordos",
    icon: Timer,
  },
  {
    key: "processosSemAtualizacao",
    label: "Sem publicação (90 dias)",
    title:
      "Processos em andamento, cadastrados há mais de 90 dias, sem publicação nesse prazo",
    href: "/painel/processos?status=em_andamento",
    icon: RefreshCw,
  },
];

/** Cartões e rodapé (sem busca de dados). */
export function ProcessTrackingCards({
  data,
  periodLabel,
}: {
  data: ProcessTracking;
  periodLabel: string;
}) {
  const visible = CARDS.filter((card) => data[card.key] !== null);
  if (visible.length === 0) {
    return (
      <p className="text-sm text-gray-500">
        Seu perfil não tem acesso a estes números.
      </p>
    );
  }
  return (
    <>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {visible.map((card) => (
          <Link
            key={card.key}
            href={card.href}
            title={card.title}
            className="min-h-11 rounded-lg p-2 hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="flex items-center gap-1 text-xs text-gray-500">
              <card.icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {card.label}
            </span>
            <strong className="block text-2xl text-gray-900">
              {data[card.key]}
            </strong>
            <span className="text-xs text-gray-500">
              {card.activity ? periodLabel : "agora"}
            </span>
          </Link>
        ))}
      </div>
      {data.monitoring && data.publicacoesAbertas !== null && (
        <p className="mt-3 text-xs text-gray-500">
          Última sincronização do monitoramento:{" "}
          {data.lastSync
            ? `${formatDateTimeBR(data.lastSync.startedAt)} · ${SYNC_STATUS[data.lastSync.status] ?? data.lastSync.status}`
            : "nenhuma ainda"}
        </p>
      )}
    </>
  );
}

export default function ProcessTrackingSection({
  period,
  periodLabel,
  refreshKey,
}: {
  period: DashboardPeriodValue;
  periodLabel: string;
  /** Muda a cada recarga do Dashboard (foco, Atualizar, outra aba). */
  refreshKey: string;
}) {
  // Nulo até ler a área lembrada, para não buscar duas vezes.
  const [area, setArea] = useState<string | null>(null);
  const [data, setData] = useState<ProcessTracking | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const preferred = readPreferredArea();
    setArea(AREAS.some((item) => item.value === preferred) ? preferred : "");
  }, []);

  useEffect(() => {
    if (area === null) return;
    let cancelled = false;
    const params = new URLSearchParams({
      kind: period.kind,
      year: String(period.year),
    });
    if (period.kind === "month") params.set("month", String(period.month));
    if (period.kind === "quarter")
      params.set("quarter", String(period.quarter));
    if (area) params.set("area", area);
    fetch(`/api/painel/dashboard/processual?${params}`, { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("falha");
        return response.json() as Promise<ProcessTracking>;
      })
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setError(false);
      })
      .catch(() => {
        if (cancelled) return;
        // Número de outro filtro não pode ficar na tela como se valesse.
        setData(null);
        setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [area, period, refreshKey]);

  return (
    <section
      aria-labelledby="processual-title"
      className="dash-card rounded-xl border border-gray-200 bg-white p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2
          id="processual-title"
          className="text-sm font-semibold text-gray-900"
        >
          Acompanhamento processual
        </h2>
        <Select
          aria-label="Área do acompanhamento processual"
          compact
          placeholder=""
          options={AREAS}
          value={area ?? ""}
          onChange={(event) => {
            setArea(event.target.value);
            if (event.target.value) savePreferredArea(event.target.value);
          }}
        />
      </div>
      {error ? (
        <p role="alert" className="text-sm text-rose-700">
          Não foi possível carregar o acompanhamento processual.
        </p>
      ) : data ? (
        <ProcessTrackingCards data={data} periodLabel={periodLabel} />
      ) : (
        <Skeleton className="h-36 rounded-xl" />
      )}
    </section>
  );
}
