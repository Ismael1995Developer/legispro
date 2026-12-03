import type { PlanCardData } from "@/lib/ia/upgrade-catalog";
import { formatBRL } from "@/lib/landing/offer";

const RELATION: Record<PlanCardData["relation"], string | null> = {
  current: "Seu plano",
  upgrade: null,
  downgrade: null,
  unknown: null,
};

/**
 * Cartão de um plano na comparação. Preço e limites vêm da LeadForge. A ação
 * (contratar) é um botão que a tela liga ao `UpgradeDialog`; plano menor que o
 * atual não oferece contratação por aqui (a troca para menos é feita na área
 * do titular na LeadForge).
 */
export default function PlanComparisonCard({
  plan,
  onSelect,
}: {
  plan: PlanCardData;
  onSelect: (plan: PlanCardData) => void;
}) {
  const current = plan.relation === "current";
  return (
    <article
      className={`flex h-full flex-col rounded-xl border p-4 ${
        current ? "border-primary bg-blue-50/40" : "border-gray-200 bg-white"
      }`}
      aria-current={current ? "true" : undefined}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-base font-semibold text-gray-900">{plan.label}</h3>
        {RELATION[plan.relation] ? (
          <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-white">
            {RELATION[plan.relation]}
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-2xl font-bold text-gray-900">
        {plan.monthlyCents != null ? formatBRL(plan.monthlyCents) : "—"}
        <span className="text-sm font-normal text-gray-600">/mês</span>
      </p>
      <ul className="mt-3 space-y-1.5 text-sm text-gray-800">
        {plan.limits.map((line) => (
          <li key={line} className="flex gap-2">
            <span aria-hidden="true" className="text-emerald-700">
              ✓
            </span>
            {line}
          </li>
        ))}
        {plan.modules.map((line) => (
          <li key={line} className="flex gap-2 text-gray-700">
            <span aria-hidden="true" className="text-emerald-700">
              ✓
            </span>
            {line}
          </li>
        ))}
      </ul>
      <div className="mt-auto pt-4">
        {plan.relation === "upgrade" || plan.relation === "unknown" ? (
          <button
            type="button"
            onClick={() => onSelect(plan)}
            disabled={!plan.href || plan.monthlyCents == null}
            className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {plan.href ? `Contratar ${plan.label}` : "Sem checkout"}
          </button>
        ) : current ? (
          <p className="text-sm font-medium text-gray-700">Plano em uso</p>
        ) : (
          <p className="text-xs text-gray-600">
            Para reduzir o plano, fale com o suporte.
          </p>
        )}
      </div>
    </article>
  );
}
