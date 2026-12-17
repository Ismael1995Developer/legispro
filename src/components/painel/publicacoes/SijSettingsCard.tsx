"use client";

/**
 * Configurações → Monitoramento jurídico. O acesso ao fornecedor é da
 * PLATAFORMA (master); aqui o admin do escritório vê a situação, liga/pausa,
 * configura as regras POR FLUXO (categoria → etapa + modo) e consulta o
 * histórico. Três áreas: Visão geral, Regras de automação e Histórico.
 *
 * Segurança: tudo é revalidado no servidor (admin, tenant, plano, etapa ativa
 * do fluxo, encerramento). Ligar a movimentação automática exige confirmação
 * aqui E no backend (`confirmAutomation`). Pausar não apaga nada.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  History,
  Info,
  LayoutDashboard,
  Workflow,
} from "lucide-react";
import ForaDoPlanoMonitoramento from "./monitoramento/ForaDoPlano";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { formatTimeBR } from "@/lib/datas";
import {
  changedCategories,
  draftOf,
  draftProblems,
  newlyAutomatic,
  rulesPayload,
  simulationKey,
  type Draft,
  type DraftRule,
  type SijState,
  type SimulationResult,
} from "./monitoramento/model";
import VisaoGeral from "./monitoramento/VisaoGeral";
import RegrasAutomacao from "./monitoramento/RegrasAutomacao";
import Historico from "./monitoramento/Historico";

type Tab = "visao" | "regras" | "historico";
type Notice = { tone: "success" | "error" | "info"; text: string };
type Pending =
  | { kind: "automation" }
  | { kind: "save-auto"; labels: string[] }
  | { kind: "switch-pipeline"; to: string };

const TABS = [
  {
    value: "visao" as const,
    label: "Visão geral",
    short: "Visão geral",
    icon: <LayoutDashboard className="h-4 w-4" aria-hidden />,
  },
  {
    value: "regras" as const,
    label: "Regras de automação",
    short: "Regras",
    icon: <Workflow className="h-4 w-4" aria-hidden />,
  },
  {
    value: "historico" as const,
    label: "Histórico",
    short: "Histórico",
    icon: <History className="h-4 w-4" aria-hidden />,
  },
];

function scrollToRule(category: string | undefined) {
  if (!category) return;
  // `scroll-mt-24` na linha: o cabeçalho azul (sticky, 64 px) não a cobre.
  document
    .getElementById(`regra-${category}`)
    ?.scrollIntoView({ behavior: "smooth", block: "center" });
}

function Skeleton() {
  const bar = "rounded bg-gray-200 motion-safe:animate-pulse";
  return (
    <div
      aria-busy="true"
      aria-label="Carregando o monitoramento"
      className="space-y-5"
    >
      <div className={`h-10 w-80 max-w-full ${bar}`} />
      <div className={`h-24 rounded-xl ${bar}`} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className={`h-24 rounded-xl ${bar}`} />
        ))}
      </div>
      <div className={`h-40 rounded-xl ${bar}`} />
    </div>
  );
}

export default function SijSettingsCard() {
  const [state, setState] = useState<SijState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Feature-043: monitoramento fora do plano (Basic sem o extra).
  const [foraDoPlano, setForaDoPlano] = useState(false);
  const [tab, setTab] = useState<Tab>("visao");
  const [pipelineId, setPipelineId] = useState("");
  const [draft, setDraft] = useState<Draft>({});
  const [serverIssues, setServerIssues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [busySwitch, setBusySwitch] = useState<"automation" | "pause" | null>(
    null,
  );
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [simulation, setSimulation] = useState<SimulationResult | null>(null);
  const [simulatedKey, setSimulatedKey] = useState("");
  const [simulating, setSimulating] = useState(false);

  const load = useCallback(async (keepPipeline?: string) => {
    setLoadError(null);
    try {
      const res = await fetch("/api/painel/integracoes/sij", {
        cache: "no-store",
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setLoadError(
          body.error ?? "Não foi possível carregar o monitoramento.",
        );
        return;
      }
      const raw = (await res.json()) as SijState | { entitled: false };
      if ("entitled" in raw && raw.entitled === false) {
        setForaDoPlano(true);
        return;
      }
      const body = raw as SijState;
      setForaDoPlano(false);
      setState(body);
      const chosen =
        body.pipelines.find((p) => String(p.id) === keepPipeline) ??
        body.pipelines.find((p) => p.key === "GERAL") ??
        body.pipelines[0];
      setPipelineId(chosen ? String(chosen.id) : "");
      setDraft(draftOf(chosen));
      setServerIssues({});
    } catch {
      setLoadError("Erro de rede ao carregar o monitoramento.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const pipeline = useMemo(
    () => state?.pipelines.find((p) => String(p.id) === pipelineId),
    [state, pipelineId],
  );
  const saved = useMemo(() => draftOf(pipeline), [pipeline]);
  const changed = useMemo(
    () => changedCategories(draft, saved),
    [draft, saved],
  );
  const problems = useMemo(
    () => ({
      ...serverIssues,
      ...(pipeline ? draftProblems(draft, pipeline) : {}),
    }),
    [serverIssues, draft, pipeline],
  );
  const dirty = changed.length > 0;

  // Alterações não salvas: o navegador avisa ao fechar/recarregar a página.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const labelOf = useCallback(
    (key: string) => state?.categories.find((c) => c.key === key)?.label ?? key,
    [state],
  );

  async function test() {
    setTesting(true);
    setNotice(null);
    try {
      const res = await fetch("/api/painel/integracoes/sij/teste", {
        method: "POST",
      });
      const body = await res.json().catch(() => ({}));
      setNotice(
        body.ok
          ? {
              tone: "success",
              text: `Conexão funcionando${body.officeName ? ` (${body.officeName})` : ""}: ${body.totalLast7Days ?? 0} publicação(ões) nos últimos 7 dias.`,
            }
          : {
              tone: "error",
              text: body.message ?? body.error ?? "Falha no teste de conexão.",
            },
      );
    } catch {
      setNotice({ tone: "error", text: "Erro de rede no teste de conexão." });
    } finally {
      setTesting(false);
    }
  }

  async function patchSwitches(
    patch: {
      automationEnabled?: boolean;
      syncPaused?: boolean;
      confirmAutomation?: true;
    },
    which: "automation" | "pause",
    success: string,
  ) {
    setBusySwitch(which);
    setNotice(null);
    try {
      const res = await fetch("/api/painel/integracoes/sij", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({
          tone: "error",
          text: body.error ?? "Não foi possível salvar.",
        });
        return;
      }
      setState((current) =>
        current ? { ...current, switches: body.switches } : current,
      );
      setNotice({ tone: "success", text: success });
    } catch {
      setNotice({ tone: "error", text: "Erro de rede. Nada foi alterado." });
    } finally {
      setBusySwitch(null);
    }
  }

  function toggleAutomation(value: boolean) {
    if (value) {
      setPending({ kind: "automation" });
      return;
    }
    void patchSwitches(
      { automationEnabled: false },
      "automation",
      "Movimentação automática desligada: as regras automáticas passam a só sugerir.",
    );
  }

  function togglePause(value: boolean) {
    void patchSwitches(
      { syncPaused: value },
      "pause",
      value
        ? "Monitoramento pausado. Nada foi apagado: publicações, regras e histórico continuam disponíveis."
        : "Monitoramento retomado. A próxima atualização automática volta a buscar publicações.",
    );
  }

  function changeRule(category: string, rule: DraftRule) {
    setDraft((current) => ({ ...current, [category]: rule }));
    setServerIssues((current) => {
      if (!(category in current)) return current;
      const next = { ...current };
      delete next[category];
      return next;
    });
    setNotice((current) => (current?.tone === "success" ? null : current));
  }

  function selectPipeline(id: string) {
    if (dirty) {
      setPending({ kind: "switch-pipeline", to: id });
      return;
    }
    applyPipeline(id);
  }

  function applyPipeline(id: string) {
    setPipelineId(id);
    setDraft(draftOf(state?.pipelines.find((p) => String(p.id) === id)));
    setServerIssues({});
    setNotice(null);
    setSimulation(null);
  }

  /** Simula o RASCUNHO (salvo ou não) — o servidor só lê, nada é gravado. */
  async function simulate() {
    if (!pipeline) return;
    const local = draftProblems(draft, pipeline);
    const first = Object.keys(local)[0];
    if (first) {
      setNotice({
        tone: "error",
        text: "Corrija as regras marcadas antes de simular.",
      });
      scrollToRule(first);
      return;
    }
    setSimulating(true);
    setNotice(null);
    const key = simulationKey(pipelineId, draft);
    try {
      const res = await fetch("/api/painel/integracoes/sij/simulacao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pipelineId: pipeline.id,
          rules: rulesPayload(draft),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const issues = Array.isArray(body.issues)
          ? (body.issues as Array<{ category: string; message: string }>)
          : [];
        setServerIssues(
          Object.fromEntries(issues.map((i) => [i.category, i.message])),
        );
        setNotice({
          tone: "error",
          text: body.error ?? "Não foi possível simular as regras.",
        });
        scrollToRule(issues[0]?.category);
        return;
      }
      setSimulation(body as SimulationResult);
      setSimulatedKey(key);
      requestAnimationFrame(() =>
        document
          .getElementById("simulacao-regras")
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
    } catch {
      setNotice({ tone: "error", text: "Erro de rede ao simular as regras." });
    } finally {
      setSimulating(false);
    }
  }

  function requestSave() {
    if (!pipeline || !state) return;
    const local = draftProblems(draft, pipeline);
    const keys = Object.keys(local);
    if (keys.length > 0) {
      setNotice({
        tone: "error",
        text:
          keys.length === 1
            ? `Ajuste a regra "${labelOf(keys[0])}" antes de salvar.`
            : `Ajuste ${keys.length} regras marcadas antes de salvar.`,
      });
      scrollToRule(keys[0]);
      return;
    }
    const automatic = newlyAutomatic(draft, saved);
    if (automatic.length > 0 && state.switches.automationEnabled) {
      setPending({ kind: "save-auto", labels: automatic.map(labelOf) });
      return;
    }
    void save();
  }

  async function save() {
    if (!pipeline || !state) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/painel/integracoes/sij", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pipelineId: pipeline.id,
          rules: rulesPayload(draft),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const issues = Array.isArray(body.issues)
          ? (body.issues as Array<{ category: string; message: string }>)
          : [];
        setServerIssues(
          Object.fromEntries(issues.map((i) => [i.category, i.message])),
        );
        setNotice({
          tone: "error",
          text: body.error ?? "Não foi possível salvar as regras.",
        });
        scrollToRule(issues[0]?.category);
        return;
      }
      const automatic = newlyAutomatic(draft, saved);
      await load(String(pipeline.id));
      setNotice({
        tone: "success",
        text:
          `Regras de "${pipeline.name}" salvas às ${formatTimeBR(new Date())}. Valem para as próximas publicações vinculadas.` +
          (automatic.length > 0 && !state.switches.automationEnabled
            ? " As regras automáticas ficam como sugestão até a movimentação automática ser ligada."
            : ""),
      });
    } catch {
      setNotice({
        tone: "error",
        text: "Erro de rede. As regras não foram salvas.",
      });
    } finally {
      setSaving(false);
    }
  }

  if (foraDoPlano) return <ForaDoPlanoMonitoramento />;

  if (loadError && !state) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
      >
        <AlertCircle className="h-4 w-4" aria-hidden /> {loadError}
        <button
          type="button"
          onClick={() => void load()}
          className="min-h-11 rounded-lg px-3 font-semibold underline underline-offset-2"
        >
          Tentar de novo
        </button>
      </div>
    );
  }

  if (!state) return <Skeleton />;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-gray-600">
          Publicações e intimações das OABs do escritório, entregues em
          Atualizações processuais.
        </p>
        {/* Celular: rótulos curtos para as três áreas caberem sem rolagem. */}
        <SegmentedControl
          ariaLabel="Áreas do monitoramento jurídico"
          value={tab}
          onChange={setTab}
          options={TABS.map((t) => ({ ...t, label: t.short }))}
          className="flex self-stretch sm:hidden"
        />
        <SegmentedControl
          ariaLabel="Áreas do monitoramento jurídico"
          value={tab}
          onChange={setTab}
          options={TABS}
          className="hidden shrink-0 self-start sm:inline-flex"
        />
      </div>

      {notice && (
        <p
          role={notice.tone === "error" ? "alert" : "status"}
          className={`flex gap-2 rounded-xl border p-3 text-sm ${
            notice.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : notice.tone === "error"
                ? "border-rose-200 bg-rose-50 text-rose-800"
                : "border-sky-200 bg-sky-50 text-sky-900"
          }`}
        >
          {notice.tone === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          ) : notice.tone === "error" ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          ) : (
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          )}
          <span>{notice.text}</span>
        </p>
      )}

      {dirty && tab !== "regras" && (
        <p className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
          Há alterações não salvas nas regras de &quot;{pipeline?.name}&quot;.
          <button
            type="button"
            onClick={() => setTab("regras")}
            className="min-h-8 font-semibold underline underline-offset-2"
          >
            Voltar às regras
          </button>
        </p>
      )}

      <div role="region" aria-label={TABS.find((t) => t.value === tab)?.label}>
        {tab === "visao" && (
          <VisaoGeral
            state={state}
            busySwitch={busySwitch}
            testing={testing}
            onToggleAutomation={toggleAutomation}
            onTogglePause={togglePause}
            onTest={() => void test()}
            onShowHistory={() => setTab("historico")}
          />
        )}
        {tab === "regras" && (
          <RegrasAutomacao
            state={state}
            pipeline={pipeline}
            pipelineId={pipelineId}
            draft={draft}
            problems={problems}
            changed={changed}
            saving={saving}
            automationEnabled={state.switches.automationEnabled}
            onPipelineChange={selectPipeline}
            onRuleChange={changeRule}
            onDiscard={() => {
              setDraft(saved);
              setServerIssues({});
            }}
            onSave={requestSave}
            simulation={simulation}
            simulationStale={
              !!simulation && simulationKey(pipelineId, draft) !== simulatedKey
            }
            simulating={simulating}
            onSimulate={() => void simulate()}
            onCloseSimulation={() => setSimulation(null)}
          />
        )}
        {tab === "historico" && (
          <Historico refreshKey={state.runs[0]?.id ?? 0} />
        )}
      </div>

      <ConfirmDialog
        isOpen={pending?.kind === "automation"}
        onClose={() => setPending(null)}
        onConfirm={() => {
          setPending(null);
          void patchSwitches(
            { automationEnabled: true, confirmAutomation: true },
            "automation",
            "Movimentação automática ligada. Cada movimento fica na auditoria e pode ser desfeito.",
          );
        }}
        variant="warning"
        title="Ligar a movimentação automática?"
        message="As regras em “Movimentar automaticamente” passarão a mover ações sozinhas assim que uma publicação chegar."
        confirmText="Ligar movimentação automática"
      >
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-700">
          <li>Nunca move para etapa de encerramento nem para trás.</li>
          <li>
            Nunca move com publicação mais antiga que a última mudança da ação.
          </li>
          <li>Tarefas de caso (workflow) não são movidas.</li>
          <li>Todo movimento fica na auditoria e pode ser desfeito.</li>
        </ul>
      </ConfirmDialog>

      <ConfirmDialog
        isOpen={pending?.kind === "save-auto"}
        onClose={() => setPending(null)}
        onConfirm={() => {
          setPending(null);
          void save();
        }}
        variant="warning"
        title="Salvar regras com movimentação automática?"
        message="Com a movimentação automática ligada, estas categorias passarão a mover ações sozinhas:"
        confirmText="Salvar e ativar"
      >
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-700">
          {pending?.kind === "save-auto" &&
            pending.labels.map((label) => <li key={label}>{label}</li>)}
        </ul>
      </ConfirmDialog>

      <ConfirmDialog
        isOpen={pending?.kind === "switch-pipeline"}
        onClose={() => setPending(null)}
        onConfirm={() => {
          if (pending?.kind === "switch-pipeline") applyPipeline(pending.to);
          setPending(null);
        }}
        variant="warning"
        title="Descartar alterações não salvas?"
        message={`As alterações nas regras de "${pipeline?.name ?? ""}" ainda não foram salvas e serão perdidas ao trocar de fluxo.`}
        confirmText="Descartar e trocar"
        cancelText="Continuar editando"
      />
    </div>
  );
}
