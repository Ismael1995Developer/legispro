"use client";

import { useState } from "react";
import HelpHint from "@/components/guia/HelpHint";
import LimitReachedNotice from "@/components/plano/LimitReachedNotice";
import PlanComparisonCard from "@/components/plano/PlanComparisonCard";
import ResourceUsageCard from "@/components/plano/ResourceUsageCard";
import UpgradeDialog, {
  type UpgradeDialogItem,
} from "@/components/plano/UpgradeDialog";
import PlanoExtrasShell, { Secao } from "@/components/painel/PlanoExtrasShell";
import type {
  CatalogItem,
  ItemStatus,
  PlanCardData,
  UpgradeCatalog,
} from "@/lib/ia/upgrade-catalog";
import { formatBRL } from "@/lib/landing/offer";
import type { LimitStatus } from "@/lib/modules/limits";
import { usageLevel } from "@/lib/modules/limits-view";

type Dados = UpgradeCatalog & { usage?: LimitStatus[] };

const STATUS_TEXTO: Record<ItemStatus, string | null> = {
  available: null,
  active: "Ativo",
  scheduled: "Começa na renovação",
  removing: "Sai na renovação",
};

const STATUS_CLASSE: Record<ItemStatus, string> = {
  available: "",
  active: "bg-emerald-50 text-emerald-900",
  scheduled: "bg-amber-50 text-amber-900",
  removing: "bg-amber-50 text-amber-900",
};

function Contratar({
  item,
  tipo,
  onSelect,
}: {
  item: CatalogItem;
  tipo: UpgradeDialogItem["kind"];
  onSelect: (item: UpgradeDialogItem) => void;
}) {
  const texto = STATUS_TEXTO[item.status];
  if (texto) {
    return (
      <span
        className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${STATUS_CLASSE[item.status]}`}
      >
        {texto}
      </span>
    );
  }
  if (!item.href) {
    return <span className="text-sm text-gray-600">Sem checkout</span>;
  }
  return (
    <button
      type="button"
      onClick={() =>
        onSelect({
          label: item.label,
          summary: item.summary,
          priceCents: item.priceCents,
          cycle: item.cycle,
          href: item.href,
          kind: tipo,
        })
      }
      className="rounded-lg border border-primary px-3 py-1.5 text-sm font-semibold text-primary hover:bg-primary hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      Contratar
    </button>
  );
}

function Lista({
  items,
  sufixo,
  tipo,
  onSelect,
}: {
  items: CatalogItem[];
  sufixo: string;
  tipo: UpgradeDialogItem["kind"];
  onSelect: (item: UpgradeDialogItem) => void;
}) {
  return (
    <ul className="divide-y divide-gray-100">
      {items.map((item) => (
        <li
          key={item.key}
          className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0">
            <p className="font-medium text-gray-900">{item.label}</p>
            {item.summary ? (
              <p className="mt-0.5 text-sm text-gray-700">{item.summary}</p>
            ) : item.summaryConflict ? (
              <p className="mt-0.5 text-sm text-gray-600">
                O que está incluso aparece no checkout.
              </p>
            ) : null}
          </div>
          <div className="flex items-center justify-between gap-4 sm:justify-end">
            <p className="text-sm font-semibold text-gray-900">
              {formatBRL(item.priceCents)}
              <span className="font-normal text-gray-600">{sufixo}</span>
            </p>
            <Contratar item={item} tipo={tipo} onSelect={onSelect} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Tela "Upgrade e serviços extras": consumo, planos, extras e serviços da LeadForge. */
export default function UpgradeExtrasPagina() {
  const [dialogo, setDialogo] = useState<UpgradeDialogItem | null>(null);

  return (
    <PlanoExtrasShell<Dados>
      titulo="Upgrade e serviços extras"
      endpoint="/api/painel/plano/extras"
      largura="max-w-6xl"
    >
      {(data) => {
        const plans = data.plans ?? [];
        const addons = data.addons ?? [];
        const services = data.services ?? [];
        const usage = data.usage ?? [];
        const noLimite = usage.filter((u) =>
          ["full", "over"].includes(usageLevel(u)),
        );
        const planoDoDialogo = (plan: PlanCardData): UpgradeDialogItem => ({
          label: `plano ${plan.label}`,
          priceCents: plan.monthlyCents ?? 0,
          cycle: "monthly",
          href: plan.href,
          kind: "plano",
        });
        return (
          <>
            <div className="rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-800">
              <p>
                {data.currentLabel ? (
                  <>
                    Seu plano atual é o{" "}
                    <strong className="text-gray-900">
                      {data.currentLabel}
                    </strong>
                    .{" "}
                  </>
                ) : null}
                Valores e periodicidade são os da LeadForge. Nada é cobrado nem
                liberado antes da confirmação do pagamento.
              </p>
              {(data.activeAddons ?? []).length > 0 ? (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {(data.activeAddons ?? []).map((a) => (
                    <li
                      key={a.label}
                      className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_CLASSE[a.status] || "bg-gray-100 text-gray-800"}`}
                    >
                      {a.label}
                      {STATUS_TEXTO[a.status]
                        ? ` · ${STATUS_TEXTO[a.status]}`
                        : ""}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            {noLimite.length > 0 ? (
              <LimitReachedNotice
                resource={noLimite[0].resource}
                showAction={false}
              />
            ) : null}

            {usage.length > 0 ? (
              <section aria-labelledby="uso-titulo">
                <div className="mb-3 flex items-center gap-2">
                  <h2
                    id="uso-titulo"
                    className="text-base font-semibold text-gray-900"
                  >
                    Consumo e limites
                  </h2>
                  <HelpHint guide="plano.limites" />
                </div>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {usage.map((status) => (
                    <ResourceUsageCard key={status.resource} status={status} />
                  ))}
                </div>
              </section>
            ) : null}

            <section aria-labelledby="planos-titulo">
              <div className="mb-3 flex items-center gap-2">
                <h2
                  id="planos-titulo"
                  className="text-base font-semibold text-gray-900"
                >
                  Comparar planos
                </h2>
                <HelpHint guide="plano.upgrade" />
              </div>
              {plans.length === 0 ? (
                <p className="rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-700">
                  Nenhum plano publicado na LeadForge agora.
                </p>
              ) : (
                <div className="grid gap-4 md:grid-cols-3">
                  {plans.map((plan) => (
                    <PlanComparisonCard
                      key={plan.code}
                      plan={plan}
                      onSelect={(p) => setDialogo(planoDoDialogo(p))}
                    />
                  ))}
                </div>
              )}
            </section>

            <Secao titulo="Recursos extras">
              <div className="-mt-1 mb-2 flex items-center gap-2 text-sm text-gray-600">
                Somam ao que o plano já inclui.
                <HelpHint guide="plano.extras" />
              </div>
              {addons.length === 0 ? (
                <p>Nenhum recurso extra publicado na LeadForge.</p>
              ) : (
                <Lista
                  items={addons}
                  sufixo="/mês"
                  tipo="extra"
                  onSelect={setDialogo}
                />
              )}
            </Secao>

            <Secao titulo="Serviços">
              {services.length === 0 ? (
                <p>Nenhum serviço avulso publicado na LeadForge.</p>
              ) : (
                <Lista
                  items={services}
                  sufixo=" · pagamento único"
                  tipo="serviço"
                  onSelect={setDialogo}
                />
              )}
            </Secao>

            <UpgradeDialog item={dialogo} onClose={() => setDialogo(null)} />
          </>
        );
      }}
    </PlanoExtrasShell>
  );
}
