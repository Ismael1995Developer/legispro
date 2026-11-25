"use client";

import { useCallback, useEffect, useState } from "react";
import Switch from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import {
  DASHBOARD_MODULES,
  DASHBOARD_MODULE_LABELS,
  DASHBOARD_VIEWS,
  DASHBOARD_VIEW_LABELS,
  DEFAULT_DASHBOARD_PREFERENCES,
  parseDashboardPreferences,
  type DashboardModule,
  type DashboardPreferences,
  type DashboardView,
} from "@/lib/dashboard/preferences";

export default function DashboardPreferencesForm() {
  const [prefs, setPrefs] = useState<DashboardPreferences>(
    DEFAULT_DASHBOARD_PREFERENCES,
  );
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const response = await fetch("/api/painel/dashboard/preferencias", {
        cache: "no-store",
      });
      if (!response.ok) throw new Error("falha");
      const body = (await response.json()) as { preferences?: unknown };
      setPrefs(parseDashboardPreferences(body.preferences));
      setState("ready");
    } catch {
      setState("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(next: DashboardPreferences, message: string) {
    const previous = prefs;
    setPrefs(next);
    setNote(null);
    const response = await fetch("/api/painel/dashboard/preferencias", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
    if (!response.ok) {
      setPrefs(previous);
      setNote("Não foi possível salvar. Tente de novo.");
      return;
    }
    const body = (await response.json()) as { preferences?: unknown };
    setPrefs(parseDashboardPreferences(body.preferences));
    setNote(message);
  }

  function toggle(key: DashboardModule) {
    void save(
      { ...prefs, modules: { ...prefs.modules, [key]: !prefs.modules[key] } },
      "Preferência salva.",
    );
  }

  function setView(defaultView: DashboardView) {
    void save({ ...prefs, defaultView }, "Modo inicial salvo.");
  }

  if (state === "loading") {
    return <p className="text-sm text-gray-500">Carregando…</p>;
  }
  if (state === "error") {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        Não foi possível carregar esta preferência.
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={() => void load()}
        >
          Tentar de novo
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-gray-600">
        Escolha o que aparece na aba do dashboard desta conta. Outros usuários
        do escritório mantêm a própria escolha.
      </p>
      <fieldset>
        <legend className="text-sm font-semibold text-gray-900">
          Modo que abre primeiro
        </legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {DASHBOARD_VIEWS.map((view) => (
            <button
              key={view}
              type="button"
              aria-pressed={prefs.defaultView === view}
              onClick={() => setView(view)}
              className={`min-h-11 rounded-lg px-4 text-sm font-medium ${
                prefs.defaultView === view
                  ? "bg-primary text-white"
                  : "border border-gray-200 bg-white text-gray-700"
              }`}
            >
              {DASHBOARD_VIEW_LABELS[view]}
            </button>
          ))}
        </div>
      </fieldset>
      <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
        {DASHBOARD_MODULES.map((key) => (
          <li
            key={key}
            className="flex items-center justify-between gap-3 px-4 py-3"
          >
            <span className="text-sm text-gray-800">
              {DASHBOARD_MODULE_LABELS[key]}
            </span>
            <Switch
              checked={prefs.modules[key]}
              label={DASHBOARD_MODULE_LABELS[key]}
              onCheckedChange={() => toggle(key)}
            />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            void save(DEFAULT_DASHBOARD_PREFERENCES, "Padrão restaurado.")
          }
        >
          Restaurar padrão
        </Button>
        {note && <p className="text-sm text-gray-600">{note}</p>}
      </div>
    </div>
  );
}
