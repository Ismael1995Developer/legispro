import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { LimitStatus } from "@/lib/modules/limits";
import type { PlanCardData } from "@/lib/ia/upgrade-catalog";
import LimitReachedNotice from "./LimitReachedNotice";
import PlanComparisonCard from "./PlanComparisonCard";
import PlanLimitIndicator from "./PlanLimitIndicator";
import ResourceUsageCard from "./ResourceUsageCard";
import UpgradeDialog from "./UpgradeDialog";

const status = (o: Partial<LimitStatus> = {}): LimitStatus => ({
  resource: "users",
  unit: "usuários",
  limit: 1,
  used: 1,
  remaining: 0,
  over: false,
  blocked: true,
  ...o,
});

describe("A5.7 — componentes de plano", () => {
  it("indicador: estado em texto e medidor acessível", () => {
    const html = renderToStaticMarkup(
      createElement(PlanLimitIndicator, {
        status: status(),
        label: "Usuários",
      }),
    );
    expect(html).toContain("1 de 1 usuários");
    expect(html).toContain("No limite");
    expect(html).toContain('role="meter"');
    expect(html).toContain('aria-valuenow="100"');
  });

  it("indicador sem limite não desenha barra", () => {
    const html = renderToStaticMarkup(
      createElement(PlanLimitIndicator, {
        status: status({ limit: null, remaining: null, blocked: false }),
        label: "Usuários",
      }),
    );
    expect(html).not.toContain('role="meter"');
    expect(html).toContain("Sem limite");
  });

  it("cartão de recurso mostra nome, consumo e a folga/excesso", () => {
    const html = renderToStaticMarkup(
      createElement(ResourceUsageCard, {
        status: status({ used: 3, over: true }),
      }),
    );
    expect(html).toContain("Usuários");
    expect(html).toContain("2 acima do limite");
  });

  it("aviso de limite: administrador vê o link; os demais veem a orientação", () => {
    const admin = renderToStaticMarkup(
      createElement(LimitReachedNotice, { resource: "users" }),
    );
    expect(admin).toContain("/painel/configuracoes/upgrade-extras");
    const staff = renderToStaticMarkup(
      createElement(LimitReachedNotice, {
        resource: "users",
        canManagePlan: false,
      }),
    );
    expect(staff).not.toContain("upgrade-extras");
    expect(staff).toContain("administrador");
  });

  it("aviso de limite usa a mensagem do servidor quando existe", () => {
    const html = renderToStaticMarkup(
      createElement(LimitReachedNotice, {
        resource: "users",
        message: "Mensagem do servidor.",
      }),
    );
    expect(html).toContain("Mensagem do servidor.");
  });

  const plan = (o: Partial<PlanCardData>): PlanCardData => ({
    code: "plus",
    label: "Plus",
    monthlyCents: 2222,
    yearlyCents: null,
    limits: ["5 usuários"],
    modules: ["Processos"],
    relation: "upgrade",
    href: "https://lf.test/assinar",
    ...o,
  });

  it("comparação: upgrade tem botão; plano atual é marcado; menor não vende", () => {
    const render = (p: PlanCardData) =>
      renderToStaticMarkup(
        createElement(PlanComparisonCard, { plan: p, onSelect: () => {} }),
      );
    expect(render(plan({}))).toContain("Contratar Plus");
    const current = render(plan({ relation: "current", href: null }));
    expect(current).toContain("Seu plano");
    expect(current).toContain('aria-current="true"');
    expect(current).not.toContain("Contratar");
    const lower = render(plan({ relation: "downgrade" }));
    expect(lower).not.toContain("<button");
    expect(lower).toContain("suporte");
  });

  it("diálogo de contratação: valor, periodicidade e aviso de que nada vale antes do pagamento", () => {
    const html = renderToStaticMarkup(
      createElement(UpgradeDialog, {
        item: {
          label: "Usuário adicional",
          summary: "+1 Usuário",
          priceCents: 555,
          cycle: "monthly",
          href: "https://lf.test/assinar",
          kind: "extra",
        },
        onClose: () => {},
      }),
    );
    expect(html).toContain("Contratar Usuário adicional");
    expect(html).toContain("R$");
    expect(html).toContain("por mês");
    expect(html).toContain("só passa a valer no escritório depois");
    expect(html).toContain("Ir para o checkout");
  });

  it("diálogo fechado não renderiza nada", () => {
    expect(
      renderToStaticMarkup(
        createElement(UpgradeDialog, { item: null, onClose: () => {} }),
      ),
    ).toBe("");
  });
});
