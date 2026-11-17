"use client";

import PlanoExtrasShell, {
  ACAO_LEADFORGE,
  Secao,
} from "@/components/painel/PlanoExtrasShell";
import type { ExtrasView } from "@/lib/ia/leadforge-client";
import { formatBRL } from "@/lib/landing/offer";

/**
 * Origem da LeadForge + caminho relativo vindo da ponte. Só caminho que começa
 * com uma barra (nunca `//` nem URL absoluta) e que fica na mesma origem;
 * qualquer outra coisa cai na área do titular. Sem URL configurada, o botão some.
 */
export function contratarUrl(
  planoUrl: string | null,
  path: string | null,
): string | null {
  if (!planoUrl) return null;
  try {
    const base = new URL(planoUrl);
    if (!path || !path.startsWith("/") || path.startsWith("//")) {
      return planoUrl;
    }
    const target = new URL(path, base.origin);
    return target.origin === base.origin ? target.toString() : planoUrl;
  } catch {
    return null;
  }
}

/** Tela "Upgrade e serviços extras": só o que dá para contratar. */
export default function UpgradeExtrasPagina() {
  return (
    <PlanoExtrasShell<ExtrasView>
      titulo="Upgrade e serviços extras"
      endpoint="/api/painel/plano/extras"
    >
      {(data) => {
        const upgrade = data.upgrade ?? null;
        const addons = data.addons ?? [];
        const services = data.services ?? [];
        const upgradeUrl = contratarUrl(data.planoUrl, upgrade?.path ?? null);
        const geralUrl = contratarUrl(data.planoUrl, null);
        const vazio = !upgrade && addons.length === 0 && services.length === 0;
        return (
          <>
            {upgrade ? (
              <Secao titulo="Upgrade de plano">
                <p className="text-base font-semibold text-gray-900">
                  {upgrade.kind === "yearly"
                    ? `${upgrade.targetLabel} anual`
                    : upgrade.targetLabel}{" "}
                  — {formatBRL(upgrade.priceCents)}/
                  {upgrade.cycle === "yearly" ? "ano" : "mês"}
                </p>
                {upgrade.savingsCents ? (
                  <p className="text-xs text-gray-500">
                    Economia de {formatBRL(upgrade.savingsCents)} por ano.
                  </p>
                ) : null}
                {upgrade.highlights.length > 0 ? (
                  <ul className="mt-2 list-disc space-y-1 pl-5">
                    {upgrade.highlights.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                ) : null}
                {upgradeUrl ? (
                  <p className="mt-3">
                    <a href={upgradeUrl} className={ACAO_LEADFORGE}>
                      Contratar upgrade
                    </a>
                  </p>
                ) : null}
              </Secao>
            ) : null}

            {addons.length > 0 ? (
              <Secao titulo="Recursos extras">
                <ul className="divide-y divide-gray-100">
                  {addons.map((a) => (
                    <li
                      key={a.key}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <span>
                        <span className="font-medium">{a.label}</span>
                        {a.summary ? (
                          <span className="ml-2 text-xs text-gray-500">
                            {a.summary}
                          </span>
                        ) : null}
                      </span>
                      <span className="font-medium">
                        {formatBRL(a.monthlyCents)}/mês
                      </span>
                    </li>
                  ))}
                </ul>
                {geralUrl ? (
                  <p className="mt-3">
                    <a href={geralUrl} className={ACAO_LEADFORGE}>
                      Contratar extras
                    </a>
                  </p>
                ) : null}
              </Secao>
            ) : null}

            {services.length > 0 ? (
              <Secao titulo="Serviços (pagamento único)">
                <ul className="divide-y divide-gray-100">
                  {services.map((s) => (
                    <li
                      key={s.key}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <span className="font-medium">{s.label}</span>
                      <span className="font-medium">
                        {formatBRL(s.amountCents)}
                      </span>
                    </li>
                  ))}
                </ul>
                {geralUrl ? (
                  <p className="mt-3">
                    <a href={geralUrl} className={ACAO_LEADFORGE}>
                      Contratar serviço
                    </a>
                  </p>
                ) : null}
              </Secao>
            ) : null}

            {vazio ? (
              <Secao titulo="Nada para contratar agora">
                <p>
                  Não há upgrades, extras ou serviços publicados para o seu
                  plano no momento.
                </p>
              </Secao>
            ) : null}
          </>
        );
      }}
    </PlanoExtrasShell>
  );
}
