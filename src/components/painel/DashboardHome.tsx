"use client";

import { Skeleton } from "@/components/ui/Loading";
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DashboardData } from "@/lib/dashboard/types";
import type { ExecutiveDashboardData } from "@/lib/dashboard/executive-repository";
import {
  DEFAULT_DASHBOARD_PREFERENCES,
  parseDashboardPreferences,
  type DashboardPreferences,
  type DashboardView,
} from "@/lib/dashboard/preferences";
import { onDataChanged } from "@/lib/painel-events";
import DashboardBody from "./dashboard/DashboardBody";
import type { DashboardPeriodValue } from "./dashboard/DashboardPeriodFilter";
import OnboardingCard from "./onboarding/OnboardingCard";
import MonitoramentoPendenteAviso from "./onboarding/MonitoramentoPendenteAviso";
import PesquisaCard from "./pesquisa/PesquisaCard";

function initialPeriod(): DashboardPeriodValue {
  const now = new Date();
  const spNow = new Date(
    now.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }),
  );
  const month = spNow.getMonth() + 1;
  return {
    kind: "month",
    year: spNow.getFullYear(),
    month,
    quarter: Math.floor((month - 1) / 3) + 1,
  };
}

export default function DashboardHome({ userName }: { userName: string }) {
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
  const defaultApplied = useRef(false);

  const [period, setPeriod] = useState<DashboardPeriodValue>(initialPeriod);
  const [execData, setExecData] = useState<ExecutiveDashboardData | null>(null);
  const [execLoading, setExecLoading] = useState(true);
  const [prefs, setPrefs] = useState<DashboardPreferences>(
    DEFAULT_DASHBOARD_PREFERENCES,
  );
  const [view, setView] = useState<DashboardView>("geral");

  const loadPrefs = useCallback(async () => {
    try {
      const response = await fetch("/api/painel/dashboard/preferencias", {
        cache: "no-store",
      });
      if (!response.ok) return;
      const body = (await response.json()) as { preferences?: unknown };
      const parsed = parseDashboardPreferences(body.preferences);
      setPrefs(parsed);
      if (!defaultApplied.current) {
        setView(parsed.defaultView);
        defaultApplied.current = true;
      }
    } catch {
      // Sem preferência salva, o painel completo continua.
    }
  }, []);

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
    void loadPrefs();
    const refresh = () => {
      void load();
      void loadPrefs();
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    // Ação movida ou publicação tratada em outra aba.
    const unsubscribe = onDataChanged(() => void load());
    return () => {
      unsubscribe();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      if (confirmationTimerRef.current)
        clearTimeout(confirmationTimerRef.current);
    };
  }, [load, loadPrefs]);

  useEffect(() => {
    let cancelled = false;
    setExecLoading(true);
    const params = new URLSearchParams({
      kind: period.kind,
      year: String(period.year),
    });
    if (period.kind === "month") params.set("month", String(period.month));
    if (period.kind === "quarter")
      params.set("quarter", String(period.quarter));
    fetch(`/api/painel/dashboard/executivo?${params}`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((result: ExecutiveDashboardData | null) => {
        if (!cancelled && result) setExecData(result);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setExecLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [period]);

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
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-900">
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

  return (
    <div className="space-y-6">
      <MonitoramentoPendenteAviso />
      <OnboardingCard />
      <PesquisaCard />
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
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
        >
          <span>{errorMessage} Os últimos dados válidos foram mantidos.</span>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            Tentar novamente
          </Button>
        </div>
      )}
      <DashboardBody
        userName={userName}
        data={data}
        execData={execData}
        execLoading={execLoading}
        period={period}
        onPeriodChange={setPeriod}
        prefs={prefs}
        view={view}
        onViewChange={setView}
        refreshing={refreshing}
        onRefresh={() => void load(true)}
      />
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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((item) => (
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
