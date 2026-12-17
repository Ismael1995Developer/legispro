"use client";

/**
 * Visão geral do monitoramento jurídico: situação, indicadores, interruptores
 * (com descrição objetiva) e teste de conexão.
 */

import Link from "next/link";
import type { ReactNode } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  Clock,
  History,
  Inbox,
  PauseCircle,
  PlugZap,
  ShieldAlert,
  Users,
} from "lucide-react";
import Switch from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { formatDateTimeBR } from "@/lib/datas";
import {
  monitoringStatus,
  nextAutomaticRun,
  runStatus,
  type SijState,
} from "./model";

const STATUS_VIEW = {
  ATIVO: {
    label: "Ativo",
    text: "As publicações e intimações das OABs cadastradas são buscadas automaticamente e entregues em Atualizações processuais.",
    icon: CheckCircle2,
    tone: "border-emerald-200 bg-emerald-50 text-emerald-800",
    iconTone: "bg-emerald-100 text-emerald-700",
  },
  PAUSADO: {
    label: "Pausado",
    text: "Nenhuma busca nova enquanto estiver pausado. Publicações, regras, sugestões e histórico continuam guardados.",
    icon: PauseCircle,
    tone: "border-amber-200 bg-amber-50 text-amber-900",
    iconTone: "bg-amber-100 text-amber-800",
  },
  SEM_OAB: {
    label: "Aguardando OAB",
    text: "O monitoramento só funciona com ao menos uma OAB cadastrada (número e UF).",
    icon: ShieldAlert,
    tone: "border-amber-200 bg-amber-50 text-amber-900",
    iconTone: "bg-amber-100 text-amber-800",
  },
  NAO_ATIVADO: {
    label: "Não ativado",
    text: "A equipe LegisPro ainda não ativou o monitoramento deste escritório. Fale com o suporte.",
    icon: AlertTriangle,
    tone: "border-rose-200 bg-rose-50 text-rose-800",
    iconTone: "bg-rose-100 text-rose-700",
  },
} as const;

function Metric({
  icon,
  label,
  value,
  hint,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition-shadow hover:shadow">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
        <span className="text-primary" aria-hidden>
          {icon}
        </span>
        {label}
      </p>
      <div className="mt-2 text-lg font-bold text-gray-900">{value}</div>
      {hint && <div className="mt-1 text-xs text-gray-600">{hint}</div>}
    </div>
  );
}

function SwitchRow({
  id,
  title,
  description,
  checked,
  busy,
  disabled,
  onChange,
}: {
  id: string;
  title: string;
  description: ReactNode;
  checked: boolean;
  busy: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p id={`${id}-titulo`} className="text-sm font-semibold text-gray-900">
          {title}
        </p>
        <p
          id={`${id}-desc`}
          className="mt-1 text-xs leading-relaxed text-gray-600"
        >
          {description}
        </p>
      </div>
      {/* Área de toque de 44 px sem aumentar o interruptor. */}
      <span className="flex min-h-11 min-w-11 shrink-0 items-center justify-center">
        <Switch
          checked={checked}
          disabled={busy || disabled}
          aria-labelledby={`${id}-titulo`}
          aria-describedby={`${id}-desc`}
          aria-busy={busy}
          onCheckedChange={onChange}
        />
      </span>
    </div>
  );
}

export default function VisaoGeral({
  state,
  busySwitch,
  testing,
  onToggleAutomation,
  onTogglePause,
  onTest,
  onShowHistory,
}: {
  state: SijState;
  busySwitch: "automation" | "pause" | null;
  testing: boolean;
  onToggleAutomation: (value: boolean) => void;
  onTogglePause: (value: boolean) => void;
  onTest: () => void;
  onShowHistory: () => void;
}) {
  const status = monitoringStatus(state);
  const view = STATUS_VIEW[status];
  const StatusIcon = view.icon;
  const lastRun = state.runs[0];
  const next = nextAutomaticRun(state);

  return (
    <div className="space-y-5">
      <section
        aria-labelledby="monitoramento-situacao"
        className={`flex flex-col gap-4 rounded-xl border p-4 sm:flex-row sm:items-center ${view.tone}`}
      >
        <span
          className={`shrink-0 self-start rounded-xl p-2.5 ${view.iconTone}`}
        >
          <StatusIcon className="h-6 w-6" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide opacity-80">
            Status do monitoramento
          </p>
          <h2 id="monitoramento-situacao" className="text-lg font-bold">
            {view.label}
          </h2>
          <p className="mt-0.5 text-sm">{view.text}</p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onTest}
          loading={testing}
          disabled={testing || !state.configured}
          leftIcon={testing ? undefined : <PlugZap className="h-4 w-4" />}
          className="min-h-11 shrink-0 bg-white"
        >
          Testar conexão
        </Button>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          icon={<BadgeCheck className="h-4 w-4" />}
          label="OABs cadastradas"
          value={state.oab.count}
          hint={
            state.oab.missing.length > 0 ? (
              <span title={state.oab.missing.map((p) => p.name).join(", ")}>
                {state.oab.missing.length}{" "}
                {state.oab.missing.length === 1
                  ? "pessoa sem OAB"
                  : "pessoas sem OAB"}
              </span>
            ) : (
              "Todos os advogados com OAB"
            )
          }
        />
        <Metric
          icon={<Clock className="h-4 w-4" />}
          label="Última atualização"
          value={
            lastRun ? (
              <span className="text-base">
                {formatDateTimeBR(lastRun.startedAt)}
              </span>
            ) : (
              <span className="text-base text-gray-600">Nenhuma ainda</span>
            )
          }
          hint={
            lastRun && (
              <span
                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${runStatus(lastRun.status).className}`}
              >
                {runStatus(lastRun.status).label}
              </span>
            )
          }
        />
        <Metric
          icon={<CalendarClock className="h-4 w-4" />}
          label="Próxima atualização"
          value={
            <span className="text-base">
              {next.kind === "PREVISTA"
                ? formatDateTimeBR(next.at)
                : next.kind === "EM_BREVE"
                  ? "Em breve"
                  : next.kind === "PAUSADA"
                    ? "Pausada"
                    : next.kind === "SEM_HISTORICO"
                      ? "No próximo ciclo"
                      : "—"}
            </span>
          }
          hint={
            next.kind === "PREVISTA" || next.kind === "EM_BREVE"
              ? "Estimativa: ciclo automático a cada 12 horas"
              : next.kind === "PAUSADA"
                ? "Retome para voltar a buscar"
                : "Duas vezes ao dia, quando ativo"
          }
        />
        <Metric
          icon={<Inbox className="h-4 w-4" />}
          label="Novas publicações"
          value={state.newPublications ?? 0}
          hint={
            <Link
              href="/painel/atualizacoes"
              className="font-semibold text-primary underline-offset-2 hover:underline focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Aguardando triagem →
            </Link>
          }
        />
      </div>

      {state.oab.count === 0 && (
        <p
          role="alert"
          className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
        >
          <Users className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            Cadastre a OAB (número e UF) de ao menos um advogado em Usuários ou
            no cadastro de advogados parceiros. Sem OAB, nenhuma publicação é
            identificada.
          </span>
        </p>
      )}
      {state.oab.count > 0 && state.oab.missing.length > 0 && (
        <p className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">
          Sem OAB cadastrada:{" "}
          <strong className="font-semibold">
            {state.oab.missing.map((person) => person.name).join(", ")}
          </strong>
          . As publicações dessas pessoas não serão identificadas.
        </p>
      )}

      <section
        aria-labelledby="monitoramento-gerais"
        className="rounded-xl border border-gray-200 bg-white p-4"
      >
        <h2
          id="monitoramento-gerais"
          className="mb-3 text-sm font-bold text-gray-900"
        >
          Configurações gerais
        </h2>
        <div className="divide-y divide-gray-100">
          <SwitchRow
            id="sw-automacao"
            title="Movimentação automática"
            checked={state.switches.automationEnabled}
            busy={busySwitch === "automation"}
            onChange={onToggleAutomation}
            description={
              <>
                Ligada: regras em <strong>Movimentar automaticamente</strong>{" "}
                movem a ação na hora, com auditoria e opção de desfazer.
                Desligada: essas regras só sugerem. Pede confirmação para ligar.
              </>
            }
          />
          <SwitchRow
            id="sw-pausa"
            title="Pausar o monitoramento"
            checked={state.switches.syncPaused}
            busy={busySwitch === "pause"}
            onChange={onTogglePause}
            description="Interrompe as buscas automáticas e o botão Atualizar agora. Nada é apagado: publicações, regras, sugestões e histórico continuam disponíveis."
          />
        </div>
      </section>

      <div className="flex justify-end">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onShowHistory}
          leftIcon={<History className="h-4 w-4" />}
          className="min-h-11"
        >
          Ver histórico de atualizações
        </Button>
      </div>
    </div>
  );
}
