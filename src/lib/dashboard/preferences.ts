/** O que cada usuário escolhe ver na aba do dashboard. Nulo no banco = tudo ligado. */

export const DASHBOARD_MODULES = [
  "atencao",
  "meuDia",
  "financeiro",
  "prazos",
  "processual",
  "graficos",
  "gestao",
  "leitura",
] as const;

export type DashboardModule = (typeof DASHBOARD_MODULES)[number];

export const DASHBOARD_VIEWS = [
  "geral",
  "juridico",
  "financeiro",
  "gestao",
] as const;

export type DashboardView = (typeof DASHBOARD_VIEWS)[number];

export const DASHBOARD_MODULE_LABELS: Record<DashboardModule, string> = {
  atencao: "Sua atenção é necessária",
  meuDia: "Meu dia",
  financeiro: "Visão financeira",
  prazos: "Prazos e audiências",
  processual: "Acompanhamento processual",
  graficos: "Gráficos",
  gestao: "Gestão do escritório",
  leitura: "Leitura do escritório",
};

export const DASHBOARD_VIEW_LABELS: Record<DashboardView, string> = {
  geral: "Geral",
  juridico: "Jurídico",
  financeiro: "Financeiro",
  gestao: "Gestão",
};

export interface DashboardPreferences {
  modules: Record<DashboardModule, boolean>;
  defaultView: DashboardView;
}

export const DEFAULT_DASHBOARD_PREFERENCES: DashboardPreferences = {
  modules: {
    atencao: true,
    meuDia: true,
    financeiro: true,
    prazos: true,
    processual: true,
    graficos: true,
    gestao: true,
    leitura: true,
  },
  defaultView: "geral",
};

function isView(value: unknown): value is DashboardView {
  return (
    typeof value === "string" &&
    (DASHBOARD_VIEWS as readonly string[]).includes(value)
  );
}

/** JSON ausente ou quebrado volta ao painel completo. */
export function parseDashboardPreferences(raw: unknown): DashboardPreferences {
  const modules = { ...DEFAULT_DASHBOARD_PREFERENCES.modules };
  let defaultView: DashboardView = "geral";
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { modules, defaultView };
  }
  const record = raw as { modules?: unknown; defaultView?: unknown };
  if (
    record.modules &&
    typeof record.modules === "object" &&
    !Array.isArray(record.modules)
  ) {
    const stored = record.modules as Record<string, unknown>;
    for (const key of DASHBOARD_MODULES) {
      if (typeof stored[key] === "boolean") modules[key] = stored[key];
    }
  }
  if (isView(record.defaultView)) defaultView = record.defaultView;
  return { modules, defaultView };
}

/**
 * Aplica um PATCH. Devolve null quando o corpo não é um ajuste válido,
 * para não gravar lixo nem apagar a preferência sem querer.
 */
export function applyDashboardPreferencesPatch(
  current: DashboardPreferences,
  patch: unknown,
): DashboardPreferences | null {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return null;
  const body = patch as { modules?: unknown; defaultView?: unknown };
  const next = parseDashboardPreferences(current);
  let touched = false;

  if (body.modules !== undefined) {
    if (
      !body.modules ||
      typeof body.modules !== "object" ||
      Array.isArray(body.modules)
    ) {
      return null;
    }
    const mods = body.modules as Record<string, unknown>;
    for (const key of Object.keys(mods)) {
      if (!(DASHBOARD_MODULES as readonly string[]).includes(key)) return null;
      if (typeof mods[key] !== "boolean") return null;
      next.modules[key as DashboardModule] = mods[key] as boolean;
      touched = true;
    }
  }

  if (body.defaultView !== undefined) {
    if (!isView(body.defaultView)) return null;
    next.defaultView = body.defaultView;
    touched = true;
  }

  return touched ? next : null;
}

/** Abas que ainda têm algum bloco ligado. Jurídico fica: as publicações moram nele. */
export function visibleDashboardViews(
  prefs: DashboardPreferences,
): DashboardView[] {
  const views: DashboardView[] = ["geral", "juridico"];
  if (prefs.modules.financeiro || prefs.modules.graficos)
    views.push("financeiro");
  if (prefs.modules.gestao || prefs.modules.graficos) views.push("gestao");
  return views;
}

export function resolveDashboardView(
  prefs: DashboardPreferences,
  requested: DashboardView,
): DashboardView {
  const visible = visibleDashboardViews(prefs);
  return visible.includes(requested) ? requested : "geral";
}
