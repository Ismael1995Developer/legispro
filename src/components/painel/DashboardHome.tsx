"use client";

import {
  useCallback,
  useEffect,
  useState,
  type ComponentType,
  type SVGProps,
} from "react";
import Link from "next/link";
import {
  UserSquare2,
  Scale,
  CalendarClock,
  AlertTriangle,
  Gavel,
  Flame,
  CalendarDays,
  Wallet,
  FileSignature,
  FileText,
  ClipboardList,
  ArrowRight,
  RefreshCw,
  Handshake,
  KanbanSquare,
} from "lucide-react";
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
    concluido: { label: "Concluído", badge: "bg-emerald-100 text-emerald-700" },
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
  });
}

export default function DashboardHome() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const r = await fetch("/api/painel/dashboard", { cache: "no-store" });
      if (!r.ok) throw new Error("fetch failed");
      setData(await r.json());
      setError(false);
    } catch {
      setError(true);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    // Mantém os números frescos: recarrega ao voltar o foco à aba.
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  if (error) {
    return (
      <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
        Não foi possível carregar o dashboard.
      </p>
    );
  }

  if (!data) {
    return (
      <div className="space-y-5" aria-label="Carregando dashboard">
        <div className="h-14 animate-pulse rounded-xl bg-gray-100" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-24 animate-pulse rounded-xl bg-gray-100"
            />
          ))}
        </div>
        <div className="h-52 animate-pulse rounded-xl bg-gray-100" />
      </div>
    );
  }

  const k = data.kpis;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-500">
            Resumo do escritório: clientes, processos, prazos e finanças.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={refreshing}
          title="Atualizar dados"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-60"
        >
          <RefreshCw
            className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
          />
          Atualizar
        </button>
      </div>

      {/* Ações rápidas */}
      <div className="flex flex-wrap gap-2">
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

      {/* Foco do dia + Resumo do mês */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-sm font-semibold text-gray-900 mb-3">
            Foco do dia
          </p>
          <div className="flex gap-6">
            <Stat label="Prazos hoje" value={data.foco.prazos} />
            <Stat label="Audiências hoje" value={data.foco.audiencias} />
            <Stat label="Atendimentos hoje" value={data.foco.atendimentos} />
          </div>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-sm font-semibold text-gray-900 mb-3">
            Resumo do mês
          </p>
          <div className="flex gap-6">
            <Stat label="Novos clientes" value={data.mes.novosClientes} />
            <Stat label="Atendimentos" value={data.mes.atendimentos} />
            <div>
              <p className="text-2xl font-bold text-emerald-700">
                {formatBRL(data.mes.recebido)}
              </p>
              <p className="text-xs text-gray-500">Recebido</p>
            </div>
          </div>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
        <Kpi
          href="/painel/clientes"
          icon={UserSquare2}
          color="bg-sky-500"
          label="Clientes ativos"
          value={k.clientesAtivos}
        />
        <Kpi
          href="/painel/processos"
          icon={Scale}
          color="bg-indigo-500"
          label="Processos ativos"
          value={k.processosAtivos}
        />
        <Kpi
          href="/painel/processos"
          icon={CalendarClock}
          color="bg-amber-500"
          label="Prazos (7 dias)"
          value={k.prazos7dias}
        />
        <Kpi
          href="/painel/processos"
          icon={AlertTriangle}
          color="bg-red-500"
          label="Prazos vencidos"
          value={k.prazosVencidos}
        />
        <Kpi
          href="/painel/processos"
          icon={Gavel}
          color="bg-purple-500"
          label="Audiências (30 dias)"
          value={k.audienciasProximas}
        />
        <Kpi
          href="/painel/crm"
          icon={Flame}
          color="bg-orange-500"
          label="Leads quentes"
          value={k.leadsQuentes}
        />
        <Kpi
          href="/painel/agendamentos"
          icon={CalendarDays}
          color="bg-emerald-500"
          label="Agendamentos novos"
          value={k.agendamentosNovos}
        />
      </div>

      {/* Financeiro */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-400">
            Financeiro
          </h2>
          <Link
            href="/painel/financeiro"
            className="text-sm text-primary-dark hover:underline inline-flex items-center gap-1"
          >
            Ver tudo <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Money
            href="/painel/financeiro?type=receita&status=pendente"
            label="A receber"
            period="Carteira atual"
            value={data.finance.aReceber}
            tone="amber"
          />
          <Money
            href="/painel/financeiro?type=receita&status=pago"
            label="Recebido"
            period="Acumulado"
            value={data.finance.recebido}
            tone="emerald"
          />
          <Money
            href="/painel/financeiro?type=despesa&status=pendente"
            label="A pagar"
            period="Carteira atual"
            value={data.finance.aPagar}
            tone="red"
          />
          <Money
            href="/painel/financeiro"
            label="Saldo"
            period="Acumulado"
            value={data.finance.saldo}
            tone={data.finance.saldo >= 0 ? "sky" : "red"}
          />
        </div>
      </div>

      {/* Atualizações processuais (DJEN) */}
      <AtualizacoesProcessuais />

      {/* Listas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ListCard title="Próximos prazos" icon={CalendarClock}>
          {data.proximosPrazos.length === 0 ? (
            <Empty text="Nenhum prazo em aberto." />
          ) : (
            data.proximosPrazos.map((p) => (
              <Link
                key={p.id}
                href={`/painel/processos/${p.processId}`}
                className="flex items-center justify-between gap-2 py-2 hover:bg-gray-50 -mx-2 px-2 rounded"
              >
                <span className="min-w-0">
                  <span className="block text-sm text-gray-800 truncate">
                    {p.title}
                  </span>
                  <span className="block text-xs text-gray-400 truncate">
                    {p.clientName ?? "—"} · {p.processNumber}
                  </span>
                </span>
                <span className="flex items-center gap-2 shrink-0 text-xs">
                  <span className="text-gray-600">{fmtDate(p.dueDate)}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-medium ${DEADLINE_META[p.status].badge}`}
                  >
                    {DEADLINE_META[p.status].label}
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
            data.proximasAudiencias.map((h) => (
              <Link
                key={h.id}
                href={`/painel/processos/${h.processId}`}
                className="flex items-center justify-between gap-2 py-2 hover:bg-gray-50 -mx-2 px-2 rounded"
              >
                <span className="min-w-0">
                  <span className="block text-sm text-gray-800 truncate">
                    {h.type}
                  </span>
                  <span className="block text-xs text-gray-400 truncate">
                    {h.clientName ?? "—"} · {h.processNumber}
                  </span>
                </span>
                <span className="text-xs text-gray-600 shrink-0">
                  {fmtDateTime(h.date)}
                </span>
              </Link>
            ))
          )}
        </ListCard>

        <ListCard title="Agendamentos novos" icon={CalendarDays}>
          {data.agendamentosRecentes.length === 0 ? (
            <Empty text="Nenhum agendamento novo." />
          ) : (
            data.agendamentosRecentes.map((b) => (
              <Link
                key={b.id}
                href="/painel/agendamentos"
                className="flex items-center justify-between gap-2 py-2 hover:bg-gray-50 -mx-2 px-2 rounded"
              >
                <span className="min-w-0">
                  <span className="block text-sm text-gray-800 truncate">
                    {b.clientName}
                  </span>
                  <span className="block text-xs text-gray-400 truncate">
                    {b.area ?? "Consulta"}
                  </span>
                </span>
                <span className="text-xs text-gray-600 shrink-0">
                  {fmtDate(b.preferredDate)} · {b.preferredTime}
                </span>
              </Link>
            ))
          )}
        </ListCard>

        <ListCard title="Leads quentes" icon={Flame}>
          {data.leadsQuentes.length === 0 ? (
            <Empty text="Nenhum lead quente no momento." />
          ) : (
            data.leadsQuentes.map((l) => (
              <Link
                key={l.id}
                href={`/painel/crm/${l.id}`}
                className="flex items-center justify-between gap-2 py-2 hover:bg-gray-50 -mx-2 px-2 rounded"
              >
                <span className="min-w-0">
                  <span className="block text-sm text-gray-800 truncate">
                    {l.name ?? "Visitante sem nome"}
                  </span>
                  <span className="block text-xs text-gray-400 truncate">
                    {l.area ?? "Área não identificada"}
                  </span>
                </span>
                <span className="flex items-center gap-2 shrink-0 text-xs">
                  <span className="text-gray-600">{fmtDate(l.lastSeenAt)}</span>
                  <span className="px-2 py-0.5 rounded-full font-medium bg-orange-100 text-orange-700">
                    {l.score}
                  </span>
                </span>
              </Link>
            ))
          )}
        </ListCard>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      <p className="text-xs text-gray-500">{label}</p>
    </div>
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
    <Link
      href={href}
      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark transition-colors"
    >
      <Icon className="w-4 h-4" /> {label}
    </Link>
  );
}

function Kpi({
  href,
  icon: Icon,
  color,
  label,
  value,
}: {
  href: string;
  icon: IconType;
  color: string;
  label: string;
  value: number;
}) {
  return (
    <Link
      href={href}
      className="bg-white border border-gray-200 rounded-xl p-4 hover:shadow-sm transition-shadow"
    >
      <div className={`inline-flex p-2 rounded-lg ${color} mb-2`}>
        <Icon className="w-5 h-5 text-white" />
      </div>
      <div className="text-2xl font-bold text-gray-900">{value}</div>
      <div className="text-xs text-gray-500">{label}</div>
    </Link>
  );
}

// Cartões em fundo branco com acento colorido à esquerda — alto contraste e
// código de cores preservado (o fundo claro anterior tinha baixa visibilidade).
const MONEY_TONES: Record<string, { bar: string; value: string }> = {
  amber: { bar: "border-l-amber-400", value: "text-amber-700" },
  emerald: { bar: "border-l-emerald-500", value: "text-emerald-700" },
  red: { bar: "border-l-red-500", value: "text-red-600" },
  sky: { bar: "border-l-sky-500", value: "text-sky-700" },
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
  const t = MONEY_TONES[tone] ?? MONEY_TONES.sky;
  return (
    <Link
      href={href}
      className={`rounded-xl bg-white border border-gray-200 border-l-4 ${t.bar} p-4 shadow-sm`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-gray-500">{label}</p>
        <span className="text-[10px] uppercase tracking-wide text-gray-400">
          {period}
        </span>
      </div>
      <p className={`text-xl font-bold ${t.value}`}>{formatBRL(value)}</p>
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
    <div className="bg-white border border-gray-200 rounded-xl p-4">
      <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2 mb-2">
        <Icon className="w-4 h-4 text-primary" /> {title}
      </h2>
      <div className="divide-y divide-gray-100">{children}</div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="text-sm text-gray-400 py-2">{text}</p>;
}
