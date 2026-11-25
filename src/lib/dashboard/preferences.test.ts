import { describe, expect, it } from "vitest";
import {
  DEFAULT_DASHBOARD_PREFERENCES,
  applyDashboardPreferencesPatch,
  parseDashboardPreferences,
  resolveDashboardView,
  visibleDashboardViews,
} from "./preferences";

describe("preferências do dashboard", () => {
  it("trata ausência e lixo como o painel completo", () => {
    expect(parseDashboardPreferences(null)).toEqual(
      DEFAULT_DASHBOARD_PREFERENCES,
    );
    expect(parseDashboardPreferences("nao")).toEqual(
      DEFAULT_DASHBOARD_PREFERENCES,
    );
    expect(parseDashboardPreferences({ modules: { atencao: false } })).toEqual({
      ...DEFAULT_DASHBOARD_PREFERENCES,
      modules: { ...DEFAULT_DASHBOARD_PREFERENCES.modules, atencao: false },
    });
  });

  it("recusa um patch que não é um ajuste", () => {
    expect(
      applyDashboardPreferencesPatch(DEFAULT_DASHBOARD_PREFERENCES, null),
    ).toBeNull();
    expect(
      applyDashboardPreferencesPatch(DEFAULT_DASHBOARD_PREFERENCES, {
        modules: { inventado: true },
      }),
    ).toBeNull();
    expect(
      applyDashboardPreferencesPatch(DEFAULT_DASHBOARD_PREFERENCES, {
        defaultView: "escuro",
      }),
    ).toBeNull();
  });

  it("grava só o que foi pedido e esconde a aba que ficou vazia", () => {
    const next = applyDashboardPreferencesPatch(DEFAULT_DASHBOARD_PREFERENCES, {
      modules: { financeiro: false, graficos: false },
      defaultView: "financeiro",
    });
    expect(next?.modules.financeiro).toBe(false);
    expect(next?.modules.gestao).toBe(true);
    expect(next && visibleDashboardViews(next)).not.toContain("financeiro");
    expect(next && resolveDashboardView(next, next.defaultView)).toBe("geral");
  });
});
