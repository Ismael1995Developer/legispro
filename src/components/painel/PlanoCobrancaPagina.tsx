"use client";

import PlanoExtrasShell, {
  ACAO_LEADFORGE,
  Secao,
} from "@/components/painel/PlanoExtrasShell";
import type { PlanoView } from "@/lib/ia/leadforge-client";
import { formatDateBR, saoPauloDateKey } from "@/lib/datas";
import { formatBRL } from "@/lib/landing/offer";

const CICLO = { monthly: "Mensal", yearly: "Anual" } as const;
/** Valores de `SaasSubscriptionStatus` na LeadForge. */
const STATUS_ASSINATURA: Record<string, string> = {
  pending_payment: "Aguardando pagamento",
  active: "Ativa",
  past_due: "Pagamento em atraso",
  cancel_at_period_end: "Cancela no fim do período",
  read_only: "Somente leitura",
  suspended: "Suspensa",
  ended: "Encerrada",
  refunded: "Estornada",
  abandoned: "Não concluída",
};
/** Valores de `SaasChargeStatus` na LeadForge. */
const STATUS_FATURA: Record<string, string> = {
  open: "Em aberto",
  paid: "Paga",
  void: "Cancelada",
  expired: "Vencida",
  refunded: "Estornada",
  partially_refunded: "Estorno parcial",
  charged_back: "Contestada",
};
/** Extra ainda por começar ou de saída, ao lado do nome. */
const STATUS_EXTRA: Record<string, string> = {
  scheduled: " (começa na renovação)",
  removal_scheduled: " (sai na renovação)",
};

const dia = (iso: string) => formatDateBR(saoPauloDateKey(new Date(iso)));

/** Tela "Plano e cobrança": só o plano e a cobrança, dados da LeadForge. */
export default function PlanoCobrancaPagina() {
  return (
    <PlanoExtrasShell<PlanoView>
      titulo="Plano e cobrança"
      endpoint="/api/painel/plano"
    >
      {(data) => {
        if (data.exempt) {
          return (
            <Secao titulo="Conta isenta">
              <p className="text-base font-semibold text-gray-900">
                Parabéns. Esta conta é isenta de cobrança.
              </p>
              <p className="mt-2">
                Por isso o plano, a próxima cobrança e as faturas não aparecem
                aqui. O escritório segue com acesso, sem mensalidade.
              </p>
            </Secao>
          );
        }
        const sub = data.subscription ?? null;
        const invoices = data.invoices ?? [];
        return (
          <>
            <Secao titulo="Seu plano">
              {sub ? (
                <dl className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-gray-500">Plano</dt>
                    <dd className="font-medium">{sub.packageLabel}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Situação</dt>
                    <dd className="font-medium">
                      {STATUS_ASSINATURA[sub.status] ?? sub.status}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Ciclo</dt>
                    <dd className="font-medium">{CICLO[sub.billingCycle]}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Período atual até</dt>
                    <dd className="font-medium">
                      {sub.currentPeriodEnd ? dia(sub.currentPeriodEnd) : "—"}
                    </dd>
                  </div>
                  {sub.pendingPackageLabel ? (
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-gray-500">
                        Mudança agendada
                      </dt>
                      <dd className="font-medium">
                        Passa para {sub.pendingPackageLabel} na próxima
                        renovação.
                      </dd>
                    </div>
                  ) : null}
                </dl>
              ) : (
                <p>Seu escritório ainda não tem uma assinatura paga.</p>
              )}
              {data.addons && data.addons.length > 0 ? (
                <p className="mt-3">
                  <span className="text-xs text-gray-500">Extras ativos: </span>
                  {data.addons
                    .map((a) => `${a.label}${STATUS_EXTRA[a.status] ?? ""}`)
                    .join(", ")}
                </p>
              ) : null}
            </Secao>

            {data.nextCharge ? (
              <Secao titulo="Próxima cobrança">
                <p className="text-base font-semibold text-gray-900">
                  {formatBRL(data.nextCharge.amountCents)}
                </p>
                <p className="text-xs text-gray-500">
                  Vence em {dia(data.nextCharge.dueAt)}
                </p>
              </Secao>
            ) : null}

            <Secao titulo="Últimas faturas">
              {invoices.length === 0 ? (
                <p>Nenhuma fatura ainda.</p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {invoices.map((fatura) => (
                    <li
                      key={fatura.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <span>
                        {dia(fatura.periodStart)} a {dia(fatura.periodEnd)}
                      </span>
                      <span className="font-medium">
                        {formatBRL(fatura.amountCents)}
                      </span>
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                        {STATUS_FATURA[fatura.status] ?? fatura.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Secao>

            {data.planoUrl ? (
              <p>
                <a href={data.planoUrl} className={ACAO_LEADFORGE}>
                  Gerenciar pagamento na LeadForge
                </a>
              </p>
            ) : null}

            {data.planoUrl && data.subscription ? (
              <p className="text-xs text-gray-500">
                Quer cancelar?{" "}
                <a href={`${data.planoUrl}#cancelar`} className="underline">
                  Cancelar a assinatura
                </a>{" "}
                (abre a LeadForge, onde o titular confirma; o acesso continua
                até o fim do período pago).
              </p>
            ) : null}
          </>
        );
      }}
    </PlanoExtrasShell>
  );
}
