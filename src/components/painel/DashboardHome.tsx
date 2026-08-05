"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type SVGProps,
} from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  FileSignature,
  FileText,
  Flame,
  Gavel,
  Handshake,
  KanbanSquare,
  RefreshCw,
  Scale,
  ShieldAlert,
  UserSquare2,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatBRL } from "@/lib/financeiro/labels";
import type { DeadlineStatus } from "@/lib/processos/deadline-status";
import type { DashboardData } from "@/lib/dashboard/types";
import AtualizacoesProcessuais from "./AtualizacoesProcessuais";

type IconType = ComponentType<SVGProps<SVGSVGElement>>;

const DEADLINE_META: Record<DeadlineStatus, { label: string; badge: string }> =
  {
    vencido: { label: "Vencido", badge: "bg-red-100 text-red-700" },
    urgente: { label: "Urgente", badge: "bg-orange-100 text-orange-700" },
    proximo: { label: "Próximo", badge: "bg-amber-100 text-amber-700" },
    no_prazo: { label: "No prazo", badge: "bg-gray-100 text-gray-600" },
    concluido: {
      label: "Concluído",
      badge: "bg-emerald-100 text-emerald-700",
    },
  };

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

export default function DashboardHome() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [state, setState] = useState<
    "loading" | "ready" | "error" | "forbidden"
  >("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [updated, setUpdated] = useState(false);
  const dataRef = useRef<DashboardData | null>(null);
  const requestRef = useRef<Promise<void> | null>(null);
  const confirmationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  const load = useCallback((showConfirmation = false) => {
    if (requestRef.current) return requestRef.current;
    if (dataRef.current) setRefreshing(true);
    else setState("loading");
    setErrorMessage(null);

    const request = (async () => {
      try {
        const response = await fetch("/api/painel/dashboard", {
          cache: "no-store",
        });
        if (response.status === 403) {
          setState("forbidden");
          return;
        }
        if (!response.ok)
          throw new Error("Não foi possível consultar os dados.");
        const nextData = (await response.json()) as DashboardData;
        dataRef.current = nextData;
        setData(nextData);
        setState("ready");
        if (showConfirmation) {
          setUpdated(true);
          if (confirmationTimerRef.current)
            clearTimeout(confirmationTimerRef.current);
          confirmationTimerRef.current = setTimeout(
            () => setUpdated(false),
            3000,
          );
        }
      } catch (error) {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Não foi possível carregar o Dashboard.",
        );
        if (!dataRef.current) setState("error");
      } finally {
        setRefreshing(false);
        requestRef.current = null;
      }
    })();
    requestRef.current = request;
    return request;
  }, []);

  useEffect(() => {
    void load();
    const refresh = () => void load();
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      if (confirmationTimerRef.current)
        clearTimeout(confirmationTimerRef.current);
    };
  }, [load]);

  if (state === "forbidden") {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-900">
        <ShieldAlert className="mb-2 h-6 w-6" />
        <h1 className="text-lg font-semibold">Acesso não permitido</h1>
        <p className="mb-0 text-sm">
          Seu perfil não possui permissão para consultar os indicadores do
          escritório.
        </p>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-800">
        <p className="text-sm font-medium">
          {errorMessage ?? "Não foi possível carregar o Dashboard."}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void load()}
          className="mt-3"
        >
          Tentar novamente
        </Button>
      </div>
    );
  }

  if (state === "loading" || !data) return <DashboardSkeleton />;

  const kpis = data.kpis;
  const periods = data.meta.periods;
  const monthQuery = `createdFrom=${periods.monthStart}&createdTo=${periods.monthEnd}`;
  const todayAgenda = `view=lista&from=${periods.today}&to=${periods.today}`;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-500">
            Dados reais do escritório, atualizados no fuso de São Paulo.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void load(true)}
          loading={refreshing}
          leftIcon={!refreshing ? <RefreshCw className="h-4 w-4" /> : undefined}
          aria-label="Atualizar todos os indicadores do Dashboard"
        >
          Atualizar
        </Button>
      </div>

      {updated && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4" /> Indicadores atualizados.
        </div>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          <span>{errorMessage} Os últimos dados válidos foram mantidos.</span>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            Tentar novamente
          </Button>
        </div>
      )}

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
        <QuickAction
          href="/painel/posts/novo"
          icon={FileText}
          label="Novo artigo"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <SectionCard title="Foco do dia">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
            <Stat
              href={`/painel/agenda?${todayAgenda}&category=PRAZO`}
              label="Prazos hoje"
              value={data.foco.prazos}
              title="Prazos não concluídos com vencimento hoje em São Paulo"
            />
            <Stat
              href={`/painel/agenda?${todayAgenda}&category=AUDIENCIA`}
              label="Audiências hoje"
              value={data.foco.audiencias}
              title="Audiências agendadas para hoje em São Paulo"
            />
            <Stat
              href={`/painel/atendimentos?from=${periods.today}&to=${periods.today}`}
              label="Atendimentos hoje"
              value={data.foco.atendimentos}
              title="Atendimentos criados hoje"
            />
            <Stat
              href={`/painel/agenda?${todayAgenda}&category=AGENDAMENTO`}
              label="Agendamentos hoje"
              value={data.foco.agendamentos}
              title="Agendamentos novos ou confirmados para hoje"
            />
            <Stat
              href={`/painel/acoes?dueFrom=${periods.today}&dueTo=${periods.today}`}
              label="Ações hoje"
              value={data.foco.acoes}
              title="Ações não concluídas com prazo hoje"
            />
          </div>
        </SectionCard>
        <SectionCard title="Resumo do mês">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
            <Stat
              href={`/painel/clientes?${monthQuery}`}
              label="Novos clientes"
              value={data.mes.novosClientes}
              title="Clientes cadastrados no mês atual"
            />
            <Stat
              href={`/painel/atendimentos?from=${periods.monthStart}&to=${periods.monthEnd}`}
              label="Atendimentos"
              value={data.mes.atendimentos}
              title="Atendimentos criados no mês atual"
            />
            <Stat
              href={`/painel/processos?${monthQuery}`}
              label="Processos"
              value={data.mes.processos}
              title="Processos cadastrados no mês atual"
            />
            <Stat
              href={`/painel/acoes?${monthQuery}`}
              label="Ações"
              value={data.mes.acoes}
              title="Ações cadastradas no mês atual"
            />
            <Stat
              href={`/painel/acordos?${monthQuery}`}
              label="Acordos"
              value={data.mes.acordos}
              title="Acordos cadastrados no mês atual"
            />
            <Link
              href={`/painel/financeiro?type=receita&status=pago&from=${periods.monthStart}&to=${periods.monthEnd}`}
              className="rounded-lg focus-visible:ring-2 focus-visible:ring-primary"
              title="Receitas efetivamente pagas no mês atual"
            >
              <p className="text-xl font-bold text-emerald-700">
                {formatBRL(data.mes.recebido)}
              </p>
              <p className="text-xs text-gray-500">Recebido no mês</p>
            </Link>
          </div>
        </SectionCard>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        <Kpi
          href="/painel/clientes?status=active"
          icon={UserSquare2}
          color="bg-sky-600"
          label="Clientes ativos"
          value={kpis.clientesAtivos}
          description="Mesma regra de Clientes: isActive igual a true"
        />
        <Kpi
          href="/painel/processos?status=em_andamento"
          icon={Scale}
          color="bg-indigo-600"
          label="Processos ativos"
          value={kpis.processosAtivos}
          description="Processos com status Em andamento"
        />
        <Kpi
          href={`/painel/agenda?view=lista&category=PRAZO&from=${periods.today}&to=${periods.next7End}`}
          icon={CalendarClock}
          color="bg-amber-600"
          label="Prazos (7 dias)"
          value={kpis.prazos7dias}
          description="Prazos não concluídos de hoje até os próximos sete dias"
        />
        <Kpi
          href="/painel/agenda?view=lista&category=PRAZO&late=true"
          icon={AlertTriangle}
          color="bg-red-600"
          label="Prazos vencidos"
          value={kpis.prazosVencidos}
          description="Prazos não concluídos anteriores a hoje"
        />
        <Kpi
          href={`/painel/agenda?view=lista&category=AUDIENCIA&from=${periods.today}&to=${periods.next30End}`}
          icon={Gavel}
          color="bg-purple-600"
          label="Audiências (30 dias)"
          value={kpis.audienciasProximas}
          description="Audiências agendadas nos próximos 30 dias"
        />
        <Kpi
          href="/painel/crm?temperature=hot"
          icon={Flame}
          color="bg-orange-600"
          label="Leads quentes"
          value={kpis.leadsQuentes}
          description="Mesma regra do CRM: leads quentes que não são bots"
        />
        <Kpi
          href="/painel/agendamentos?status=NOVO"
          icon={CalendarDays}
          color="bg-emerald-600"
          label="Agendamentos novos"
          value={kpis.agendamentosNovos}
          description="Agendamentos com status Novo"
        />
      </div>

      <section aria-labelledby="finance-title">
        <div className="mb-3 flex items-center justify-between">
          <h2
            id="finance-title"
            className="text-sm font-semibold uppercase tracking-wider text-gray-500"
          >
            Financeiro
          </h2>
          <Link
            href="/painel/financeiro"
            className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
          >
            Ver tudo <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Money
            href="/painel/financeiro?type=receita&status=aberto"
            label="A receber"
            period="Carteira aberta"
            value={data.finance.aReceber}
            tone="amber"
          />
          <Money
            href={`/painel/financeiro?type=receita&status=pago&from=${periods.monthStart}&to=${periods.monthEnd}`}
            label="Recebido"
            period="Mês atual"
            value={data.finance.recebido}
            tone="emerald"
          />
          <Money
            href="/painel/financeiro?type=despesa&status=aberto"
            label="A pagar"
            period="Carteira aberta"
            value={data.finance.aPagar}
            tone="red"
          />
          <Money
            href={`/painel/financeiro?status=pago&from=${periods.monthStart}&to=${periods.monthEnd}`}
            label="Saldo"
            period="Mês atual"
            value={data.finance.saldo}
            tone={data.finance.saldo >= 0 ? "sky" : "red"}
          />
          <Money
            href="/painel/financeiro?type=receita&status=vencido"
            label="Valores vencidos"
            period="Até ontem"
            value={data.finance.vencido}
            tone="red"
          />
        </div>
      </section>

      <AtualizacoesProcessuais />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ListCard title="Próximos prazos" icon={CalendarClock}>
          {data.proximosPrazos.length === 0 ? (
            <Empty text="Nenhum prazo futuro em aberto." />
          ) : (
            data.proximosPrazos.map((deadline) => (
              <Link
                key={deadline.id}
                href={`/painel/processos/${deadline.processId}`}
                className="-mx-2 flex items-center justify-between gap-2 rounded px-2 py-2 hover:bg-gray-50"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm text-gray-800">
                    {deadline.title}
                  </span>
                  <span className="block truncate text-xs text-gray-500">
                    {deadline.clientName ?? "—"} · {deadline.processNumber}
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
                className="-mx-2 flex items-center justify-between gap-2 rounded px-2 py-2 hover:bg-gray-50"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm text-gray-800">
                    {hearing.type}
                  </span>
                  <span className="block truncate text-xs text-gray-500">
                    {hearing.clientName ?? "—"} · {hearing.processNumber}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-gray-600">
                  {fmtDateTime(hearing.date)}
                </span>
              </Link>
            ))
          )}
        </ListCard>
        <ListCard title="Agendamentos novos" icon={CalendarDays}>
          {data.agendamentosRecentes.length === 0 ? (
            <Empty text="Nenhum agendamento novo." />
          ) : (
            data.agendamentosRecentes.map((booking) => (
              <Link
                key={booking.id}
                href="/painel/agendamentos?status=NOVO"
                className="-mx-2 flex items-center justify-between gap-2 rounded px-2 py-2 hover:bg-gray-50"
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
                className="-mx-2 flex items-center justify-between gap-2 rounded px-2 py-2 hover:bg-gray-50"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm text-gray-800">
                    {lead.name ?? "Visitante sem nome"}
                  </span>
                  <span className="block truncate text-xs text-gray-500">
                    {lead.area ?? "Área não identificada"}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2 text-xs">
                  <span className="text-gray-600">
                    {fmtDate(lead.lastSeenAt)}
                  </span>
                  <span className="rounded-full bg-orange-100 px-2 py-0.5 font-medium text-orange-700">
                    {lead.score}
                  </span>
                </span>
              </Link>
            ))
          )}
        </ListCard>
      </div>

      <p className="text-right text-xs text-gray-400">
        Atualizado em {fmtDateTime(data.meta.generatedAt)} · America/Sao_Paulo
      </p>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div
      className="space-y-5"
      aria-label="Carregando Dashboard"
      aria-busy="true"
    >
      <div className="h-14 animate-pulse rounded-xl bg-gray-200" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-24 animate-pulse rounded-xl bg-gray-200"
          />
        ))}
      </div>
      <div className="h-52 animate-pulse rounded-xl bg-gray-200" />
    </div>
  );
}

function SectionCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4">
      <h2 className="mb-3 text-sm font-semibold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}

function Stat({
  href,
  label,
  title,
  value,
}: {
  href: string;
  label: string;
  title: string;
  value: number;
}) {
  return (
    <Link
      href={href}
      title={title}
      className="rounded-lg p-1 focus-visible:ring-2 focus-visible:ring-primary"
    >
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      <p className="text-xs text-gray-500">{label}</p>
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
    <Button asChild size="sm">
      <Link href={href}>
        <Icon className="h-4 w-4" />
        {label}
      </Link>
    </Button>
  );
}

function Kpi({
  href,
  icon: Icon,
  color,
  label,
  value,
  description,
}: {
  href: string;
  icon: IconType;
  color: string;
  label: string;
  value: number;
  description: string;
}) {
  return (
    <Link
      href={href}
      title={description}
      aria-label={`${label}: ${value}. ${description}`}
      className="rounded-xl border border-gray-200 bg-white p-4 transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary"
    >
      <div className={`mb-2 inline-flex rounded-lg p-2 ${color}`}>
        <Icon className="h-5 w-5 text-white" />
      </div>
      <div className="text-2xl font-bold text-gray-900">{value}</div>
      <div className="text-xs text-gray-500">{label}</div>
    </Link>
  );
}

const MONEY_TONES: Record<string, { bar: string; value: string }> = {
  amber: { bar: "border-l-amber-500", value: "text-amber-800" },
  emerald: { bar: "border-l-emerald-600", value: "text-emerald-700" },
  red: { bar: "border-l-red-600", value: "text-red-700" },
  sky: { bar: "border-l-sky-600", value: "text-sky-700" },
};

function Money({
  href,
  label,
  period,
  value,
  tone,
}: {
  href: string;
  label: string;
  period: string;
  value: number;
  tone: string;
}) {
  const selectedTone = MONEY_TONES[tone] ?? MONEY_TONES.sky;
  return (
    <Link
      href={href}
      title={`${label}: ${period}`}
      className={`rounded-xl border border-l-4 border-gray-200 bg-white p-4 shadow-sm focus-visible:ring-2 focus-visible:ring-primary ${selectedTone.bar}`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-gray-600">{label}</p>
        <span className="text-[10px] uppercase tracking-wide text-gray-500">
          {period}
        </span>
      </div>
      <p className={`text-xl font-bold ${selectedTone.value}`}>
        {formatBRL(value)}
      </p>
    </Link>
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
    <section className="rounded-xl border border-gray-200 bg-white p-4">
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
