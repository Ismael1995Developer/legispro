"use client";

import { Fragment, useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Loader2 } from "lucide-react";
import { formatBRL } from "@/lib/financeiro/labels";
import type { ChannelPerformanceRow } from "@/lib/rentabilidade/types";
import { KpiCard } from "./KpiCard";
import {
  formatBRLOrNA,
  formatCountOrNA,
  formatMultiplierOrNA,
  SEM_DADOS,
} from "./format";

interface MetaCampaignRow {
  campaignId: number;
  externalCampaignId: string;
  name: string;
  status: string | null;
  effectiveStatus: string | null;
  investimento: number;
  impressoes: number;
  alcance: number;
  cliques: number;
  leadsMeta: number;
  cpl: number | null;
  leadsCrm: number | null;
  clientes: number | null;
  contratos: number | null;
  receita: number | null;
  cac: number | null;
  roas: number | null;
  atribuicaoDisponivel: boolean;
}

interface DrillDownRow {
  level: "adset" | "ad";
  externalId: string;
  name: string;
  status: string | null;
  effectiveStatus: string | null;
  spend: number;
  impressions: number;
  clicks: number;
  leadsMeta: number;
}

const numberFmt = new Intl.NumberFormat("pt-BR");

function DrillDown({
  campaignId,
  query,
}: {
  campaignId: number;
  query: string;
}) {
  const [level, setLevel] = useState<"adset" | "ad">("adset");
  const [rows, setRows] = useState<DrillDownRow[] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(
      `/api/painel/rentabilidade/marketing/meta/campanhas/${campaignId}/drilldown?level=${level}&${query}`,
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setRows(d?.rows ?? []))
      .finally(() => setLoading(false));
  }, [campaignId, level, query]);

  return (
    <div className="bg-gray-50 px-4 py-3">
      <div className="mb-2 flex gap-1">
        {(["adset", "ad"] as const).map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => setLevel(l)}
            className={`rounded-md px-2 py-1 text-xs font-medium ${
              level === l
                ? "bg-primary text-white"
                : "bg-white text-gray-600 border border-gray-200"
            }`}
          >
            {l === "adset" ? "Conjuntos de anúncios" : "Anúncios"}
          </button>
        ))}
      </div>
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
      ) : !rows || rows.length === 0 ? (
        <p className="text-xs text-gray-400">Nada encontrado neste nível.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-[600px] w-full text-xs">
            <thead className="text-left uppercase text-gray-400">
              <tr>
                {[
                  "Nome",
                  "Status",
                  "Investimento",
                  "Impressões",
                  "Cliques",
                  "Leads",
                ].map((h) => (
                  <th key={h} className="px-2 py-1">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {rows.map((r) => (
                <tr key={r.externalId}>
                  <td className="px-2 py-1.5">{r.name}</td>
                  <td className="px-2 py-1.5 text-gray-500">
                    {r.effectiveStatus ?? r.status ?? "—"}
                  </td>
                  <td className="px-2 py-1.5">{formatBRL(r.spend)}</td>
                  <td className="px-2 py-1.5">
                    {numberFmt.format(r.impressions)}
                  </td>
                  <td className="px-2 py-1.5">{numberFmt.format(r.clicks)}</td>
                  <td className="px-2 py-1.5">{r.leadsMeta}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Bloco Meta Ads dentro da aba Marketing & Aquisição (Épico 25/26/27):
 * KPIs (a partir da linha META_ADS já calculada em `getChannelPerformance`,
 * sem endpoint redundante) + tabela de campanhas + drill-down sob demanda. */
export default function MetaCampaignsPanel({
  query,
  metaChannel,
}: {
  query: string;
  metaChannel: ChannelPerformanceRow | null;
}) {
  const [campaigns, setCampaigns] = useState<MetaCampaignRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<number | null>(null);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/painel/rentabilidade/marketing/meta/campanhas?${query}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setCampaigns(d?.campaigns ?? []))
      .finally(() => setLoading(false));
  }, [query]);

  if (!loading && campaigns.length === 0 && !metaChannel) {
    return null; // sem nada sincronizado ainda — não polui a aba com uma seção vazia
  }

  const hasUnattributed = campaigns.some((c) => !c.atribuicaoDisponivel);

  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold text-gray-900">Meta Ads</h3>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <KpiCard
          label="Investimento"
          value={metaChannel ? formatBRL(metaChannel.investimento) : SEM_DADOS}
        />
        <KpiCard
          label="Leads"
          value={metaChannel ? String(metaChannel.leads) : SEM_DADOS}
        />
        <KpiCard label="CPL" value={formatBRLOrNA(metaChannel?.cpl ?? null)} />
        <KpiCard
          label="Clientes"
          value={metaChannel ? String(metaChannel.clientes) : SEM_DADOS}
        />
        <KpiCard label="CAC" value={formatBRLOrNA(metaChannel?.cac ?? null)} />
        <KpiCard
          label="Contratos"
          value={metaChannel ? String(metaChannel.contratos) : SEM_DADOS}
        />
        <KpiCard
          label="Receita"
          value={metaChannel ? formatBRL(metaChannel.receita) : SEM_DADOS}
        />
        <KpiCard
          label="ROAS"
          value={formatMultiplierOrNA(metaChannel?.roas ?? null)}
        />
        <KpiCard
          label="LTV médio"
          value={formatBRLOrNA(metaChannel?.ltvMedio ?? null)}
        />
      </div>

      {hasUnattributed && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Clientes/contratos/receita por campanha dependem de UTM de campanha
          (utm_campaign) batendo com o ID ou nome da campanha na Meta. Sem esse
          UTM configurado nos links do anúncio, essas colunas ficam como &quot;
          {SEM_DADOS}&quot; — investimento e métricas nativas da Meta continuam
          confiáveis independente disso.
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="overflow-x-auto">
          <table className="min-w-[1200px] w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                {[
                  "",
                  "Campanha",
                  "Status",
                  "Investimento",
                  "Impressões",
                  "Alcance",
                  "Cliques",
                  "Leads",
                  "CPL",
                  "Clientes",
                  "Contratos",
                  "Receita",
                  "CAC",
                  "ROAS",
                ].map((h) => (
                  <th key={h} className="px-3 py-2">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={14}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                  </td>
                </tr>
              ) : campaigns.length === 0 ? (
                <tr>
                  <td
                    colSpan={14}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    Nenhuma campanha com atividade neste período.
                  </td>
                </tr>
              ) : (
                campaigns.map((c) => (
                  <Fragment key={c.campaignId}>
                    <tr
                      className="cursor-pointer hover:bg-gray-50"
                      onClick={() =>
                        setExpanded((v) =>
                          v === c.campaignId ? null : c.campaignId,
                        )
                      }
                    >
                      <td className="px-3 py-2 text-gray-400">
                        {expanded === c.campaignId ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </td>
                      <td className="px-3 py-2 font-medium">{c.name}</td>
                      <td className="px-3 py-2 text-gray-500">
                        {c.effectiveStatus ?? c.status ?? "—"}
                      </td>
                      <td className="px-3 py-2">{formatBRL(c.investimento)}</td>
                      <td className="px-3 py-2">
                        {numberFmt.format(c.impressoes)}
                      </td>
                      <td className="px-3 py-2">
                        {numberFmt.format(c.alcance)}
                      </td>
                      <td className="px-3 py-2">
                        {numberFmt.format(c.cliques)}
                      </td>
                      <td className="px-3 py-2">{c.leadsMeta}</td>
                      <td className="px-3 py-2">{formatBRLOrNA(c.cpl)}</td>
                      <td className="px-3 py-2">
                        {formatCountOrNA(c.clientes)}
                      </td>
                      <td className="px-3 py-2">
                        {formatCountOrNA(c.contratos)}
                      </td>
                      <td className="px-3 py-2 font-medium text-emerald-700">
                        {c.receita === null ? SEM_DADOS : formatBRL(c.receita)}
                      </td>
                      <td className="px-3 py-2">{formatBRLOrNA(c.cac)}</td>
                      <td className="px-3 py-2">
                        {formatMultiplierOrNA(c.roas)}
                      </td>
                    </tr>
                    {expanded === c.campaignId && (
                      <tr>
                        <td colSpan={14} className="p-0">
                          <DrillDown campaignId={c.campaignId} query={query} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
