"use client";

import PlanoExtrasShell, { Secao } from "@/components/painel/PlanoExtrasShell";
import Switch from "@/components/ui/switch";
import type { CatalogItem, UpgradeCatalog } from "@/lib/ia/upgrade-catalog";
import { formatBRL } from "@/lib/landing/offer";

function SwitchContratar({
  item,
}: {
  item: Pick<CatalogItem, "label" | "href" | "active">;
}) {
  if (!item.href && !item.active) {
    return <span className="text-xs text-gray-500">Sem checkout</span>;
  }
  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium text-gray-800">
      <Switch
        checked={item.active}
        href={!item.active && item.href ? item.href : undefined}
        tone={item.active ? "success" : "primary"}
        label={
          item.active ? `${item.label} liberado` : `Contratar ${item.label}`
        }
        disabled={item.active}
      />
      {item.active ? (
        <span className="font-medium text-emerald-800">Liberado</span>
      ) : (
        "Contratar"
      )}
    </span>
  );
}

function Lista({ items, sufixo }: { items: CatalogItem[]; sufixo: string }) {
  return (
    <ul className="divide-y divide-gray-100">
      {items.map((item) => (
        <li
          key={item.key}
          className="flex flex-wrap items-center justify-between gap-3 py-3"
        >
          <span className="min-w-0">
            <span className="font-medium text-gray-900">{item.label}</span>
            {item.summary ? (
              <span className="mt-0.5 block text-xs text-gray-500">
                {item.summary}
              </span>
            ) : null}
          </span>
          <span className="flex items-center gap-4">
            <span className="text-sm font-medium text-gray-900">
              {formatBRL(item.priceCents)}
              {sufixo}
            </span>
            <SwitchContratar item={item} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Tela "Upgrade e serviços extras": planos acima do atual e cada extra da LeadForge. */
export default function UpgradeExtrasPagina() {
  return (
    <PlanoExtrasShell<UpgradeCatalog>
      titulo="Upgrade e serviços extras"
      endpoint="/api/painel/plano/extras"
    >
      {(data) => {
        const upgrades = data.upgrades ?? [];
        const addons = data.addons ?? [];
        const services = data.services ?? [];
        return (
          <>
            <p className="text-sm text-gray-600">
              {data.currentLabel ? `Plano atual: ${data.currentLabel}. ` : ""}
              Cada interruptor abre o checkout da LeadForge. O serviço entra no
              escritório depois que o pagamento é confirmado.
            </p>

            <Secao titulo="Upgrade de plano">
              {upgrades.length === 0 ? (
                <p>Seu plano já inclui as opções publicadas.</p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {upgrades.map((item) => (
                    <li
                      key={item.key}
                      className="rounded-xl border border-gray-200 p-4"
                    >
                      <p className="text-base font-semibold text-gray-900">
                        {item.label} — {formatBRL(item.priceCents)}/mês
                      </p>
                      {item.highlights.length > 0 ? (
                        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-700">
                          {item.highlights.map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                      ) : null}
                      <p className="mt-3">
                        <SwitchContratar item={item} />
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Secao>

            <Secao titulo="Recursos extras">
              {addons.length === 0 ? (
                <p>Nenhum recurso extra publicado na LeadForge.</p>
              ) : (
                <Lista items={addons} sufixo="/mês" />
              )}
            </Secao>

            <Secao titulo="Serviços">
              {services.length === 0 ? (
                <p>Nenhum serviço avulso publicado na LeadForge.</p>
              ) : (
                <Lista items={services} sufixo="" />
              )}
            </Secao>
          </>
        );
      }}
    </PlanoExtrasShell>
  );
}
