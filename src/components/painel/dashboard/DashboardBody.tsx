"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Skeleton } from "@/components/ui/Loading";
import type { ComponentType, SVGProps } from "react";
import {
  CalendarClock,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  FileCheck2,
  FileSignature,
  Flame,
  Gavel,
  Handshake,
  KanbanSquare,
  Scale,
  UserSquare2,
  Users,
  Wallet,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DeadlineStatus } from "@/lib/processos/deadline-status";
import type { DashboardData } from "@/lib/dashboard/types";
import type { ExecutiveDashboardData } from "@/lib/dashboard/executive-repository";
import { buildMeuDia } from "@/lib/dashboard/meu-dia";
import {
  DASHBOARD_VIEW_LABELS,
  resolveDashboardView,
  visibleDashboardViews,
  type DashboardPreferences,
  type DashboardView,
} from "@/lib/dashboard/preferences";
import { buildOfficeReading } from "@/lib/dashboard/reading";
import { formatBRL } from "@/lib/financeiro/labels";
import { formatDateBR } from "@/lib/datas";
import { clientDisplayName } from "@/components/painel/identificacao/ProcessIdentity";
import { ProcessNumberCopy } from "@/components/painel/identificacao/ProcessNumberCopy";
import { hearingPrefillHref } from "@/lib/publicacoes/hearing-candidate-link";
import DashboardPeriodFilter, {
  periodLabel,
  type DashboardPeriodValue,
} from "./DashboardPeriodFilter";
import ExecutiveCards from "./ExecutiveCards";
import AttentionStrip from "./AttentionStrip";
import MeuDiaCard from "./MeuDiaCard";
import OfficeReading from "./OfficeReading";
import WeatherStrip from "./WeatherStrip";
import QuarterlyEstimateCard from "./QuarterlyEstimateCard";
import PublicacoesAccordion from "./PublicacoesAccordion";
import ProcessTrackingSection from "./ProcessTrackingSection";

const RevenueChart = dynamic(() => import("./RevenueChart"), {
  loading: () => <Skeleton className="h-80 rounded-xl" />,
});
const CommercialChart = dynamic(() => import("./CommercialChart"), {
  loading: () => <Skeleton className="h-80 rounded-xl" />,
});
const AreaChart = dynamic(() => import("./AreaChart"), {
  loading: () => <Skeleton className="h-80 rounded-xl" />,
});

type IconType = ComponentType<SVGProps<SVGSVGElement>>;

const DEADLINE_META: Record<DeadlineStatus, { label: string; badge: string }> =
  {
    vencido: { label: "Vencido", badge: "bg-red-100 text-red-700" },
    urgente: { label: "Urgente", badge: "bg-orange-100 text-orange-700" },
    proximo: { label: "Próximo", badge: "bg-amber-100 text-amber-700" },
    no_prazo: { label: "No prazo", badge: "bg-gray-100 text-gray-600" },
    concluido: { label: "Concluído", badge: "bg-emerald-100 text-emerald-700" },
  };

const RECEBIMENTOS_VENCIDOS =
  "/painel/financeiro?aba=lancamentos&periodo=tudo&type=receita&status=vencido";

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", {
    dateStyle: "short",
    timeZone: "America/Sao_Paulo",
  });
}

function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  });
}

function greeting(now = new Date()): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: "America/Sao_Paulo",
    }).format(now),
  );
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

function todayLabel(now = new Date()): string {
  const text = now.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function HiddenNote() {
  return (
    <p className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-600">
      Os blocos deste modo estão ocultos. Ajuste em Configurações, em Painel
      inicial.
    </p>
  );
}

export default function DashboardBody({
  userName,
  data,
  execData,
  execLoading,
  period,
  onPeriodChange,
  prefs,
  view,
  onViewChange,
  onRefresh,
  refreshing,
}: {
  userName: string;
  data: DashboardData;
  execData: ExecutiveDashboardData | null;
  execLoading: boolean;
  period: DashboardPeriodValue;
  onPeriodChange: (value: DashboardPeriodValue) => void;
  prefs: DashboardPreferences;
  view: DashboardView;
  onViewChange: (view: DashboardView) => void;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const periods = data.meta.periods;
  const todayAgenda = `view=lista&from=${periods.today}&to=${periods.today}`;
  const activeView = resolveDashboardView(prefs, view);
  const views = visibleDashboardViews(prefs);
  const finance = execData?.finance;
  const commercial = execData?.commercial;
  const selectedPeriodLabel = periodLabel(period);
  const modules = prefs.modules;

  const meuDia = buildMeuDia({
    prazosVencidos: data.kpis.prazosVencidos,
    audienciasHoje: data.foco.audiencias,
    lembretesVencidos: data.foco.lembretesVencidos,
    recebimentoVencido: data.finance.vencido,
    protocolosPendentes: data.foco.protocolosPendentes,
    prazosVencidosHref: "/painel/agenda?view=lista&category=PRAZO&late=true",
    audienciasHojeHref: `/painel/agenda?${todayAgenda}&category=AUDIENCIA`,
    lembretesHref: "/painel/lembretes",
    recebimentosHref: RECEBIMENTOS_VENCIDOS,
    protocolosHref: "/painel/processos?status=pre_protocolo",
  });

  const reading = buildOfficeReading({
    prazosVencidos: data.kpis.prazosVencidos,
    lembretesVencidos: data.foco.lembretesVencidos,
    recebimentoVencido: finance?.vencido ?? data.finance.vencido,
    receita: finance?.receita,
    receitaAnterior: finance?.receitaAnterior,
    novosClientes: commercial?.novosClientes,
    contratosFechados: commercial?.contratosFechados,
  });

  const hello = userName ? `${greeting()}, ${userName}` : greeting();

  return (
    <div className="space-y-6">
      <section className="dash-rise rounded-2xl bg-primary px-5 py-6 text-white">
        <div className="grid items-center gap-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{hello}</h1>
            <p className="mt-1 text-sm text-white/80">{todayLabel()}</p>
            <p className="mt-2 max-w-xl text-sm text-white/70">
              Acompanhe os resultados e as prioridades do seu escritório.
            </p>
          </div>
          <WeatherStrip />
          <div className="flex lg:justify-end">
            <Button
              type="button"
              variant="outline"
              className="border-white/40 bg-white text-primary hover:bg-white/90"
              onClick={onRefresh}
              loading={refreshing}
              leftIcon={
                !refreshing ? <RefreshCw className="h-4 w-4" /> : undefined
              }
            >
              Atualizar
            </Button>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap gap-2" aria-label="Ações rápidas">
        <QuickAction
          href="/painel/atendimentos/novo"
          icon={ClipboardList}
          label="Atendimento"
        />
        <QuickAction
          href="/painel/clientes/novo"
          icon={UserSquare2}
          label="Novo cliente"
        />
        <QuickAction
          href="/painel/contratos/novo"
          icon={FileCheck2}
          label="Contrato assinado"
        />
        <QuickAction
          href="/painel/processos/novo"
          icon={Scale}
          label="Novo processo"
        />
        <QuickAction
          href="/painel/financeiro/novo"
          icon={Wallet}
          label="Novo lançamento"
        />
        <QuickAction
          href="/painel/acoes/novo"
          icon={KanbanSquare}
          label="Nova ação"
        />
        <QuickAction
          href="/painel/acordos/novo"
          icon={Handshake}
          label="Novo acordo"
        />
        <QuickAction
          href="/painel/documentos/gerar"
          icon={FileSignature}
          label="Gerar documento"
        />
      </div>

      <DashboardPeriodFilter
        value={period}
        onChange={onPeriodChange}
        loading={execLoading}
      />

      {modules.atencao && (
        <AttentionStrip
          prazosVencidos={data.kpis.prazosVencidos}
          prazosHoje={data.foco.prazos}
          lembretesVencidos={data.foco.lembretesVencidos}
          prazosVencidosHref="/painel/agenda?view=lista&category=PRAZO&late=true"
          prazosHojeHref={`/painel/agenda?${todayAgenda}&category=PRAZO`}
          lembretesHref="/painel/lembretes"
        />
      )}

      {modules.meuDia && <MeuDiaCard items={meuDia} />}

      <div
        role="tablist"
        aria-label="Modo do dashboard"
        className="flex flex-wrap gap-2"
      >
        {views.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={item === activeView}
            onClick={() => onViewChange(item)}
            className={`min-h-11 rounded-lg px-4 text-sm font-medium transition-opacity ${
              item === activeView
                ? "bg-primary text-white"
                : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
            }`}
          >
            {DASHBOARD_VIEW_LABELS[item]}
          </button>
        ))}
      </div>

      <div key={activeView} className="dash-rise space-y-6">
        {activeView === "geral" && (
          <Geral
            modules={modules}
            finance={finance}
            commercial={commercial}
            loading={execLoading && !execData}
            periodLabel={selectedPeriodLabel}
            clientesAtivos={
              commercial?.clientesAtivos ?? data.kpis.clientesAtivos
            }
            processosAtivos={
              commercial?.processosAtivos ?? data.kpis.processosAtivos
            }
            reading={reading}
            vencido={finance?.vencido ?? data.finance.vencido}
          />
        )}
        {activeView === "financeiro" && (
          <Financeiro
            modules={modules}
            execData={execData}
            loading={execLoading}
            periodLabel={selectedPeriodLabel}
          />
        )}
        {activeView === "juridico" && (
          <Juridico
            modules={modules}
            data={data}
            areas={execData?.areas ?? []}
            period={period}
          />
        )}
        {activeView === "gestao" && (
          <Gestao
            modules={modules}
            data={data}
            commercial={commercial}
            series={execData?.commercialSeries}
            periodLabel={selectedPeriodLabel}
          />
        )}
      </div>

      <p className="text-right text-xs text-gray-400">
        Atualizado em {fmtDateTime(data.meta.generatedAt)} · America/Sao_Paulo
      </p>
    </div>
  );
}

function Geral({
  modules,
  finance,
  commercial,
  loading,
  periodLabel: label,
  clientesAtivos,
  processosAtivos,
  reading,
  vencido,
}: {
  modules: DashboardPreferences["modules"];
  finance: ExecutiveDashboardData["finance"] | undefined;
  commercial: ExecutiveDashboardData["commercial"] | undefined;
  loading: boolean;
  periodLabel: string;
  clientesAtivos: number;
  processosAtivos: number;
  reading: string[];
  vencido: number;
}) {
  const showFinance = modules.financeiro;
  const showGestao = modules.gestao;
  const showReading = modules.leitura;
  if (!showFinance && !showGestao && !showReading) return <HiddenNote />;
  return (
    <>
      {showFinance && (
        <section className="dash-card rounded-xl border border-gray-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-gray-900">
            Visão financeira — {label}
          </h2>
          {loading || !finance ? (
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[0, 1, 2, 3].map((item) => (
                <Skeleton key={item} className="h-24 rounded-xl" />
              ))}
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <MoneyLink
                href="/painel/financeiro?type=receita&status=pago"
                label="Receita do período"
                value={formatBRL(finance.receita)}
                note={changeNote(finance.receita, finance.receitaAnterior)}
              />
              <MoneyLink
                href="/painel/financeiro"
                label="Resultado do período"
                value={formatBRL(finance.lucro)}
                note="Receitas menos despesas"
              />
              <MoneyLink
                href={RECEBIMENTOS_VENCIDOS}
                label="Contas a receber"
                value={formatBRL(finance.aReceber)}
                note={
                  vencido > 0
                    ? `${formatBRL(vencido)} vencidos`
                    : "Nada vencido"
                }
                warn={vencido > 0}
              />
              <MoneyLink
                href="/painel/financeiro?aba=lancamentos&periodo=tudo&type=despesa&status=vencido"
                label="Contas a pagar"
                value={formatBRL(finance.aPagar)}
                note="Obrigações financeiras"
              />
            </div>
          )}
        </section>
      )}
      {showGestao && (
        <section className="dash-card rounded-xl border border-gray-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-gray-900">
            Gestão do escritório
          </h2>
          <p className="mt-1 text-xs text-gray-500">
            Novos clientes e acordos seguem {label}.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <CountLink
              href="/painel/clientes"
              label="Clientes ativos"
              value={clientesAtivos}
            />
            <CountLink
              href="/painel/processos"
              label="Processos ativos"
              value={processosAtivos}
            />
            <CountLink
              href="/painel/clientes"
              label="Novos clientes"
              value={commercial?.novosClientes ?? 0}
            />
            <CountLink
              href="/painel/acordos"
              label="Acordos"
              value={commercial?.acordosFechados ?? 0}
            />
          </div>
        </section>
      )}
      {showReading && <OfficeReading lines={reading} />}
    </>
  );
}

function Financeiro({
  modules,
  execData,
  loading,
  periodLabel: label,
}: {
  modules: DashboardPreferences["modules"];
  execData: ExecutiveDashboardData | null;
  loading: boolean;
  periodLabel: string;
}) {
  if (!modules.financeiro && !modules.graficos) return <HiddenNote />;
  return (
    <div
      className={
        loading && execData
          ? "space-y-6 opacity-60 transition-opacity"
          : "space-y-6"
      }
    >
      {modules.financeiro && (
        <section aria-labelledby="executive-title">
          <h2
            id="executive-title"
            className="mb-3 text-sm font-semibold uppercase tracking-wider text-gray-500"
          >
            Visão financeira — {label}
          </h2>
          {execData ? (
            <ExecutiveCards
              finance={execData.finance}
              commercial={execData.commercial}
            />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }, (_, index) => (
                <Skeleton key={index} className="h-24 rounded-xl" />
              ))}
            </div>
          )}
        </section>
      )}
      {modules.graficos && execData && (
        <RevenueChart data={execData.revenueSeries} />
      )}
      {modules.financeiro && execData && (
        <QuarterlyEstimateCard estimate={execData.estimate} />
      )}
    </div>
  );
}

function Juridico({
  modules,
  data,
  areas,
  period,
}: {
  modules: DashboardPreferences["modules"];
  data: DashboardData;
  areas: ExecutiveDashboardData["areas"];
  period: DashboardPeriodValue;
}) {
  return (
    <>
      {modules.prazos && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <ListCard title="Próximos prazos" icon={CalendarClock}>
            {data.proximosPrazos.length === 0 ? (
              <Empty text="Nenhum prazo futuro em aberto." />
            ) : (
              data.proximosPrazos.map((deadline) => (
                <Link
                  key={
                    deadline.actionId
                      ? `acao-${deadline.actionId}`
                      : `prazo-${deadline.id}`
                  }
                  href={deadline.href}
                  className="-mx-2 flex min-h-11 items-center justify-between gap-2 rounded px-2 py-2 hover:bg-gray-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-gray-800">
                      {deadline.title}
                    </span>
                    <span className="flex min-w-0 flex-wrap items-center gap-x-1 text-xs text-gray-500">
                      <span className="truncate">
                        {clientDisplayName(
                          deadline.clientName,
                          deadline.clientAccess,
                        )}
                      </span>
                      <span>·</span>
                      {deadline.processNumber ? (
                        <ProcessNumberCopy number={deadline.processNumber} />
                      ) : (
                        <span>Aguardando protocolo</span>
                      )}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-xs">
                    <span className="text-gray-600">
                      {fmtDate(deadline.dueDate)}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-medium ${DEADLINE_META[deadline.status].badge}`}
                    >
                      {DEADLINE_META[deadline.status].label}
                    </span>
                  </span>
                </Link>
              ))
            )}
          </ListCard>
          <ListCard title="Próximas audiências" icon={Gavel}>
            {data.proximasAudiencias.length === 0 ? (
              <Empty text="Nenhuma audiência agendada." />
            ) : (
              data.proximasAudiencias.map((hearing) => (
                <Link
                  key={hearing.id}
                  href={`/painel/processos/${hearing.processId}`}
                  className="-mx-2 flex min-h-11 items-center justify-between gap-2 rounded px-2 py-2 hover:bg-gray-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-gray-800">
                      {hearing.type}
                    </span>
                    <span className="flex min-w-0 flex-wrap items-center gap-x-1 text-xs text-gray-500">
                      <span className="truncate">
                        {clientDisplayName(
                          hearing.clientName,
                          hearing.clientAccess,
                        )}
                      </span>
                      <span>·</span>
                      {hearing.processNumber ? (
                        <ProcessNumberCopy number={hearing.processNumber} />
                      ) : (
                        <span>Aguardando protocolo</span>
                      )}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-gray-600">
                    {fmtDateTime(hearing.date)}
                  </span>
                </Link>
              ))
            )}
            <HearingsToConfirm pending={data.audienciasAConfirmar} />
          </ListCard>
        </div>
      )}
      {modules.processual && (
        <ProcessTrackingSection
          period={period}
          periodLabel={periodLabel(period)}
          refreshKey={data.meta.generatedAt}
        />
      )}
      {modules.graficos && <AreaChart data={areas} />}
      <PublicacoesAccordion />
    </>
  );
}

function Gestao({
  modules,
  data,
  commercial,
  series,
  periodLabel: label,
}: {
  modules: DashboardPreferences["modules"];
  data: DashboardData;
  commercial: ExecutiveDashboardData["commercial"] | undefined;
  series: ExecutiveDashboardData["commercialSeries"] | undefined;
  periodLabel: string;
}) {
  if (!modules.gestao && !modules.graficos) return <HiddenNote />;
  return (
    <>
      {modules.gestao && commercial && (
        <section className="dash-card rounded-xl border border-gray-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold text-gray-900">
            Atividade em {label}
          </h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Stat
              href="/painel/atendimentos"
              icon={ClipboardList}
              label="Atendimentos"
              value={commercial.atendimentos}
              title="Atendimentos criados no período"
            />
            <Stat
              href="/painel/clientes"
              icon={Users}
              label="Novos clientes"
              value={commercial.novosClientes}
              title="Clientes cadastrados no período"
            />
            <Stat
              href="/painel/clientes"
              icon={ClipboardCheck}
              label="Vindos de lead"
              value={commercial.contratosFechados}
              title="Clientes do período que nasceram de um lead"
            />
            <Stat
              href="/painel/processos"
              icon={Scale}
              label="Processos cadastrados"
              value={commercial.processosCriados}
              title="Processos cadastrados no período"
            />
            <Stat
              href="/painel/acoes"
              icon={KanbanSquare}
              label="Ações cadastradas"
              value={commercial.acoesCriadas}
              title="Ações cadastradas no período"
            />
          </div>
        </section>
      )}
      {modules.graficos && series && <CommercialChart data={series} />}
      {modules.gestao && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <ListCard title="Agendamentos novos" icon={CalendarDays}>
            {data.agendamentosRecentes.length === 0 ? (
              <Empty text="Nenhum agendamento novo." />
            ) : (
              data.agendamentosRecentes.map((booking) => (
                <Link
                  key={booking.id}
                  href="/painel/agendamentos?status=NOVO"
                  className="-mx-2 flex min-h-11 items-center justify-between gap-2 rounded px-2 py-2 hover:bg-gray-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-gray-800">
                      {booking.clientName}
                    </span>
                    <span className="block truncate text-xs text-gray-500">
                      {booking.area ?? "Consulta"}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-gray-600">
                    {fmtDate(booking.preferredDate)} · {booking.preferredTime}
                  </span>
                </Link>
              ))
            )}
          </ListCard>
          <ListCard title="Leads quentes" icon={Flame}>
            {data.leadsQuentes.length === 0 ? (
              <Empty text="Nenhum lead quente no momento." />
            ) : (
              data.leadsQuentes.map((lead) => (
                <Link
                  key={lead.id}
                  href={`/painel/crm/${lead.id}`}
                  className="-mx-2 flex min-h-11 items-center justify-between gap-2 rounded px-2 py-2 hover:bg-gray-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-gray-800">
                      {lead.name ?? "Visitante sem nome"}
                    </span>
                    <span className="block truncate text-xs text-gray-500">
                      {lead.area ?? "Área não identificada"}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-gray-600">
                    {fmtDate(lead.lastSeenAt)}
                  </span>
                </Link>
              ))
            )}
          </ListCard>
        </div>
      )}
    </>
  );
}

function changeNote(current: number, previous: number): string {
  if (previous === 0) return "Sem base no período anterior";
  const change = ((current - previous) / previous) * 100;
  const formatted = `${change > 0 ? "+" : ""}${change.toLocaleString("pt-BR", {
    maximumFractionDigits: 1,
  })}%`;
  return `${formatted} em relação ao período anterior`;
}

function MoneyLink({
  href,
  label,
  value,
  note,
  warn = false,
}: {
  href: string;
  label: string;
  value: string;
  note: string;
  warn?: boolean;
}) {
  return (
    <Link
      href={href}
      className="dash-card block rounded-xl border border-gray-200 p-4 hover:bg-gray-50"
    >
      <p className="text-xs text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-gray-900">{value}</p>
      <p
        className={`mt-1 text-xs ${warn ? "font-medium text-amber-700" : "text-gray-500"}`}
      >
        {note}
      </p>
    </Link>
  );
}

function CountLink({
  href,
  label,
  value,
}: {
  href: string;
  label: string;
  value: number;
}) {
  return (
    <Link
      href={href}
      className="block rounded-xl border border-gray-200 p-3 hover:bg-gray-50"
    >
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      <p className="text-xs text-gray-500">{label}</p>
    </Link>
  );
}

function Stat({
  href,
  icon: Icon,
  label,
  title,
  value,
}: {
  href: string;
  icon: IconType;
  label: string;
  title: string;
  value: number;
}) {
  return (
    <Link
      href={href}
      title={title}
      className="min-h-11 rounded-lg p-2 focus-visible:ring-2 focus-visible:ring-primary"
    >
      <p className="flex items-center gap-1 text-xs text-gray-500">
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {label}
      </p>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
    </Link>
  );
}

function QuickAction({
  href,
  icon: Icon,
  label,
}: {
  href: string;
  icon: IconType;
  label: string;
}) {
  return (
    <Button asChild className="min-h-11">
      <Link href={href}>
        <Icon className="h-4 w-4" />
        {label}
      </Link>
    </Button>
  );
}

function ListCard({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: IconType;
  children: React.ReactNode;
}) {
  return (
    <section className="dash-card rounded-xl border border-gray-200 bg-white p-4">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-gray-900">
        <Icon className="h-4 w-4 text-primary" />
        {title}
      </h2>
      <div className="divide-y divide-gray-100">{children}</div>
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="py-2 text-sm text-gray-500">{text}</p>;
}

/** Audiências indicadas no texto das comunicações e ainda não registradas:
 * separadas das agendadas e fora dos números até a pessoa conferir. */
function HearingsToConfirm({
  pending,
}: {
  pending: DashboardData["audienciasAConfirmar"];
}) {
  if (pending.total === 0) return null;
  return (
    <div className="pt-3">
      <p className="mb-1 text-xs font-semibold text-amber-800">
        A confirmar — indicadas nas comunicações ({pending.total})
      </p>
      {pending.items.map((candidate) => (
        <Link
          key={candidate.publicationId}
          href={hearingPrefillHref({
            processId: candidate.processId,
            publicationId: candidate.publicationId,
            date: candidate.date,
            time: candidate.time,
            type: candidate.type,
          })}
          title={`“${candidate.evidence}”`}
          className="-mx-2 flex min-h-11 items-center justify-between gap-2 rounded px-2 py-2 hover:bg-amber-50"
        >
          <span className="min-w-0">
            <span className="block truncate text-sm text-gray-800">
              {candidate.type ?? "Audiência"}
              <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                Aguardando confirmação
              </span>
            </span>
            <span className="block truncate text-xs text-gray-500">
              {clientDisplayName(candidate.clientName, candidate.clientAccess)}{" "}
              · {candidate.processNumber ?? "—"}
              {" · "}comunicação de {formatDateBR(candidate.source.availableAt)}
            </span>
          </span>
          <span className="shrink-0 text-right text-xs text-gray-600">
            {formatDateBR(candidate.date)}
            {candidate.time ? ` ${candidate.time}` : ""}
            <span className="block font-medium text-primary-dark">
              Conferir
            </span>
          </span>
        </Link>
      ))}
    </div>
  );
}
