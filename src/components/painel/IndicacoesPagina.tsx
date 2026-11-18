"use client";

import { useState } from "react";
import PlanoExtrasShell, { Secao } from "@/components/painel/PlanoExtrasShell";
import { contratarUrl } from "@/components/painel/UpgradeExtrasPagina";
import type { ReferralView } from "@/lib/ia/leadforge-client";
import { formatBRL } from "@/lib/landing/offer";

/** Benefício de quem indica, em uma frase (regras da LeadForge). */
export function rewardText(
  r: Pick<ReferralView, "rewardType" | "rewardAmount" | "rewardMonths">,
): string {
  const months = r.rewardMonths
    ? ` por ${r.rewardMonths} ${r.rewardMonths === 1 ? "mês" : "meses"}`
    : "";
  const percent = (r.rewardAmount / 100).toLocaleString("pt-BR", {
    maximumFractionDigits: 2,
  });
  switch (r.rewardType) {
    case "SEATS":
      return `${r.rewardAmount} ${r.rewardAmount === 1 ? "usuário extra" : "usuários extras"}${months}`;
    case "CREDIT_FIXED":
      return `crédito de ${formatBRL(r.rewardAmount)}`;
    case "CREDIT_PERCENT":
      return `crédito de ${percent}% do valor pago pelo indicado`;
    case "DISCOUNT":
      return `${percent}% de desconto na mensalidade${months}`;
  }
}

/** Configurações › Programa de indicações (Feature-044). */
export default function IndicacoesPagina() {
  const [copied, setCopied] = useState(false);
  return (
    <PlanoExtrasShell<ReferralView>
      titulo="Programa de indicações"
      endpoint="/api/painel/indicacoes"
    >
      {(data) => {
        if (!data.code) return null;
        const link = contratarUrl(data.planoUrl, data.path ?? null);
        const regras = data as ReferralView;
        return (
          <>
            {regras.active === false ? (
              <Secao titulo="Programa pausado">
                <p>
                  O programa de indicações está pausado no momento. Seu link
                  continua guardado e volta a valer quando ele for reativado.
                </p>
              </Secao>
            ) : null}

            <Secao titulo="Como funciona">
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  Indique o LegisPro para outro escritório com o seu link.
                </li>
                <li>
                  Quando ele contratar e o pagamento for confirmado, você ganha{" "}
                  <strong>{rewardText(regras)}</strong>.
                </li>
                <li>
                  {regras.validationDays > 0
                    ? `O benefício é liberado ${regras.validationDays} ${regras.validationDays === 1 ? "dia" : "dias"} depois do pagamento confirmado.`
                    : "O benefício é liberado logo depois do pagamento confirmado."}{" "}
                  Estorno antes disso cancela a indicação.
                </li>
              </ul>
            </Secao>

            <Secao titulo="Seu link de indicação">
              {link ? (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    readOnly
                    value={link}
                    aria-label="Seu link de indicação"
                    className="min-w-0 flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800"
                    onFocus={(e) => e.currentTarget.select()}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard
                        ?.writeText(link)
                        .then(() => setCopied(true))
                        .catch(() => setCopied(false));
                    }}
                    className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
                  >
                    {copied ? "Copiado" : "Copiar link"}
                  </button>
                </div>
              ) : (
                <p>
                  Seu código de indicação: <strong>{regras.code}</strong>
                </p>
              )}
            </Secao>

            <Secao titulo="Seus resultados">
              <dl className="grid gap-3 sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-gray-500">Indicados</dt>
                  <dd className="text-lg font-semibold">{regras.referred}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Em carência</dt>
                  <dd className="text-lg font-semibold">{regras.eligible}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Convertidos</dt>
                  <dd className="text-lg font-semibold">{regras.converted}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Crédito</dt>
                  <dd className="text-lg font-semibold">
                    {formatBRL(regras.creditBalanceCents)}
                  </dd>
                </div>
              </dl>
            </Secao>
          </>
        );
      }}
    </PlanoExtrasShell>
  );
}
