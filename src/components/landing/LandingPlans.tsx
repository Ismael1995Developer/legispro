"use client";

/**
 * Seção "Planos" da landing (Feature-032.2). Recebe a oferta já validada
 * (o cliente busca depois do HTML): nome, preços, limites e módulos. Aqui só
 * se escolhe o ciclo e se monta o link de assinatura. Sem oferta válida mostra
 * "planos indisponíveis": nunca preço guardado no código nem valor antigo, e o
 * botão de assinar não existe sem preço validado.
 */

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { CheckCircle2, Minus, Plus } from "lucide-react";
import {
  shouldDelaySubscribeNavigation,
  SUBSCRIBE_NAVIGATION_DELAY_MS,
  trackLandingSubscribe,
} from "@/lib/landing/meta-attribution";
import {
  annualSavings,
  formatBRL,
  includesOabMonitoring,
  oabAddonFor,
  oabAvailability,
  isProviderModule,
  packageLimits,
  planLimitRows,
  priceFor,
  subscribeUrl,
  trialAnnouncement,
  type BillingCycle,
  type LandingOffer,
  type LandingPackage,
  type OfferResult,
} from "@/lib/landing/offer";
import { trackLandingInteraction } from "@/lib/landing/landing-events";
import { useCampaignHref } from "@/lib/landing/use-campaign-href";
import { WhatsAppDemoLink } from "./WhatsAppDemoLink";
import { PAYMENT_NOTE, PLAN_MATRIX, PLANS, trialNote } from "./content";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-legis-gold-dark";

interface Props {
  result: OfferResult;
  /** Base da LeadForge para o cadastro (sem barra final), ou `null`. */
  base: string | null;
}

export function LandingPlans({ result, base }: Props) {
  useEffect(() => {
    const el = document.getElementById("planos");
    if (!el || typeof IntersectionObserver === "undefined") return;
    let sent = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (sent || !entries.some((entry) => entry.isIntersecting)) return;
        sent = true;
        trackLandingInteraction("view_plans");
        observer.disconnect();
      },
      { threshold: 0.35 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      id="planos"
      className="scroll-mt-4 bg-legis-canvas px-4 py-16 sm:px-6 sm:py-24"
      aria-labelledby="planos-titulo"
    >
      <div className="mx-auto w-full max-w-6xl">
        <h2
          id="planos-titulo"
          className="land-reveal [hyphens:manual] text-3xl font-semibold tracking-tight text-legis-ink sm:text-4xl"
        >
          {PLANS.title}
        </h2>
        {result.status === "ok" ? (
          <PlansGrid
            offer={result.offer}
            base={base}
            trial={trialAnnouncement(result.offer)}
          />
        ) : (
          <Unavailable reason={result.reason} />
        )}
      </div>
    </section>
  );
}

function Unavailable({
  reason,
}: {
  reason: "not_configured" | "not_published" | "error";
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const message =
    reason === "not_published"
      ? "Os planos ainda não foram publicados."
      : "Não foi possível carregar os planos agora.";
  return (
    <div
      role="status"
      className="mt-10 max-w-xl rounded-2xl border border-neutral-light bg-neutral-white p-6"
    >
      <p className="text-lg text-legis-ink">{message}</p>
      <p className="mt-2 text-base text-legis-muted">
        Tente novamente em instantes ou peça os valores pelo WhatsApp.
      </p>
      <button
        type="button"
        disabled={pending}
        onClick={() => start(() => router.refresh())}
        className={`mt-5 min-h-[48px] rounded-xl bg-legis-navy px-6 py-3 text-base text-neutral-white transition hover:bg-legis-navy-hover disabled:opacity-60 ${FOCUS}`}
      >
        {pending ? "Atualizando..." : "Tentar novamente"}
      </button>
    </div>
  );
}

function PlansGrid({
  offer,
  base,
  trial,
}: {
  offer: LandingOffer;
  base: string | null;
  trial: ReturnType<typeof trialAnnouncement>;
}) {
  const { packages, addons } = offer;
  const oab = oabAvailability(offer);
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  // O anual só é oferecido se algum plano o publica.
  const hasYearly = packages.some((p) => p.yearlyCents !== null);

  return (
    <>
      <p className="mt-4 max-w-2xl text-lg text-legis-muted">
        {PLANS.subtitle}
      </p>
      {oab ? (
        <p className="mb-0 mt-4 max-w-3xl rounded-xl border border-legis-gold/40 bg-neutral-white p-4 text-base leading-relaxed text-legis-navy">
          {oab}
        </p>
      ) : null}

      {hasYearly ? (
        <div
          role="radiogroup"
          aria-label="Periodicidade da cobrança"
          className="mt-8 inline-flex rounded-xl border border-neutral-light bg-neutral-white p-1"
        >
          {(
            [
              ["monthly", "Mensal"],
              ["yearly", "Anual"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={cycle === value}
              onClick={() => setCycle(value)}
              className={`min-h-[44px] rounded-lg px-5 py-2 text-base transition ${FOCUS} ${
                cycle === value
                  ? "bg-legis-navy text-neutral-white"
                  : "text-legis-navy hover:bg-legis-canvas"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      <p className="mt-4 max-w-3xl text-sm leading-relaxed text-legis-muted">
        {trialNote(trial)}
      </p>

      <ul className="mt-10 grid gap-6 lg:grid-cols-3">
        {packages.map((pkg) => (
          <PlanCard
            key={pkg.code}
            pkg={pkg}
            cycle={cycle}
            base={base}
            oabAddon={oabAddonFor(addons, pkg.code)}
          />
        ))}
      </ul>
      <p className="mt-6 text-center text-sm text-legis-muted">
        {PAYMENT_NOTE}
      </p>
      <p className="mb-0 text-center">
        <WhatsAppDemoLink
          placement="plans"
          className={`inline-flex min-h-11 items-center rounded px-2 text-base font-semibold text-legis-navy underline underline-offset-4 ${FOCUS}`}
        />
      </p>
      <PlanMatrix packages={packages} addons={addons} />
    </>
  );
}

const OAB_MONITORING = "Monitoramento de publicações pela OAB";

/** Feature-074.9: o módulo do fornecedor nunca aparece pelo nome; o
 * monitoramento entra só quando a oferta o declara. */
function cardModules(pkg: LandingPackage) {
  const modules = pkg.modules.filter(
    (module) => !isProviderModule(module.label),
  );
  return includesOabMonitoring(pkg)
    ? [...modules, { label: OAB_MONITORING, planned: false }]
    : modules;
}

function PlanMatrix({
  packages,
  addons,
}: {
  packages: LandingPackage[];
  addons: LandingOffer["addons"];
}) {
  const limitRows = planLimitRows(packages);
  const rows = [
    ...new Set(
      packages.flatMap((pkg) => cardModules(pkg).map((module) => module.label)),
    ),
  ];
  if (rows.length === 0 && limitRows.length === 0) return null;

  const column = (pkg: LandingPackage) =>
    pkg.code === "plus" ? "bg-legis-gold/10" : "";
  const group = (title: string) => (
    <tr>
      <th
        scope="colgroup"
        colSpan={packages.length + 1}
        className="bg-legis-canvas px-5 pb-2 pt-5 text-xs font-semibold uppercase tracking-[0.12em] text-legis-muted"
      >
        {title}
      </th>
    </tr>
  );

  return (
    <div className="land-reveal mt-16">
      <h3 className="text-2xl font-semibold text-legis-ink">
        {PLAN_MATRIX.title}
      </h3>
      <p className="mt-2 text-base text-legis-muted">{PLAN_MATRIX.lead}</p>
      <p className="mt-1 text-sm text-legis-muted sm:hidden">
        {PLAN_MATRIX.swipe}
      </p>
      <div className="relative mt-6 overflow-x-auto rounded-2xl border border-neutral-light bg-neutral-white shadow-sm">
        <table className="w-full min-w-[34rem] sm:min-w-[40rem] border-collapse text-left text-sm">
          <caption className="sr-only">{PLAN_MATRIX.title}</caption>
          <thead>
            <tr className="border-b border-neutral-light">
              <th
                scope="col"
                className="sticky left-0 z-10 w-36 bg-neutral-white px-4 py-4 text-sm font-semibold text-legis-muted sm:static sm:w-2/5 sm:px-5"
              >
                {PLAN_MATRIX.resource}
              </th>
              {packages.map((pkg) => (
                <th
                  key={pkg.code}
                  scope="col"
                  className={`px-4 py-4 text-center text-base font-semibold text-legis-ink ${column(pkg)}`}
                >
                  {pkg.code === "plus" ? (
                    <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-legis-gold-dark">
                      Em destaque
                    </span>
                  ) : null}
                  {pkg.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-light">
            {limitRows.length > 0 ? group(PLAN_MATRIX.limitsGroup) : null}
            {limitRows.map((row) => (
              <tr
                key={row.label}
                className="transition-colors hover:bg-legis-canvas/60"
              >
                <th
                  scope="row"
                  className="sticky left-0 z-10 w-36 bg-neutral-white px-4 py-3.5 font-medium text-legis-navy sm:static sm:w-auto sm:px-5"
                >
                  {row.label}
                </th>
                {row.values.map((value, index) => (
                  <td
                    key={packages[index]!.code}
                    className={`px-4 py-3.5 text-center ${column(packages[index]!)} ${
                      value
                        ? "text-base font-semibold text-legis-ink"
                        : "text-legis-muted"
                    }`}
                  >
                    {value ?? "—"}
                    {value ? null : (
                      <span className="sr-only">{PLAN_MATRIX.absent}</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
            {rows.length > 0 ? group(PLAN_MATRIX.modulesGroup) : null}
            {rows.map((label) => (
              <tr
                key={label}
                className="transition-colors hover:bg-legis-canvas/60"
              >
                <th
                  scope="row"
                  className="sticky left-0 z-10 w-36 bg-neutral-white px-4 py-3.5 font-medium text-legis-navy sm:static sm:w-auto sm:px-5"
                >
                  {label}
                </th>
                {packages.map((pkg) => {
                  const found = cardModules(pkg).find(
                    (item) => item.label === label,
                  );
                  return (
                    <td
                      key={pkg.code}
                      className={`px-4 py-3.5 text-center ${column(pkg)}`}
                    >
                      {!found &&
                      label === OAB_MONITORING &&
                      oabAddonFor(addons, pkg.code) ? (
                        <span className="rounded-full bg-legis-canvas px-2.5 py-1 text-xs text-legis-navy">
                          {PLAN_MATRIX.optional}
                        </span>
                      ) : !found ? (
                        <>
                          <Minus
                            className="mx-auto h-5 w-5 text-legis-muted/60"
                            aria-hidden="true"
                          />
                          <span className="sr-only">{PLAN_MATRIX.absent}</span>
                        </>
                      ) : found.planned ? (
                        <span className="rounded-full bg-legis-canvas px-2.5 py-1 text-xs text-legis-muted">
                          {PLAN_MATRIX.planned}
                        </span>
                      ) : (
                        <>
                          <CheckCircle2
                            className="mx-auto h-5 w-5 text-legis-green"
                            aria-hidden="true"
                          />
                          <span className="sr-only">
                            {PLAN_MATRIX.included}
                          </span>
                        </>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PlanCard({
  pkg,
  cycle,
  base,
  oabAddon,
}: {
  pkg: LandingPackage;
  cycle: BillingCycle;
  base: string | null;
  oabAddon: LandingOffer["addons"][number] | null;
}) {
  const featured = pkg.code === "plus";
  const cents = priceFor(pkg, cycle);
  const savings = cycle === "yearly" ? annualSavings(pkg) : null;
  const url = useCampaignHref(
    cents === null ? null : subscribeUrl(base, pkg.code, cycle),
  );
  const limits = packageLimits(pkg);
  const modules = cardModules(pkg);

  return (
    <li
      className={`land-reveal relative flex flex-col rounded-2xl border bg-neutral-white p-6 transition-shadow hover:shadow-xl sm:p-8 ${
        featured
          ? "border-legis-gold shadow-xl ring-2 ring-legis-gold lg:-translate-y-2"
          : "border-neutral-light"
      }`}
    >
      {featured ? (
        <span className="absolute -top-3 left-6 rounded-full bg-legis-gold px-3 py-1 text-xs text-legis-navy-dark">
          Em destaque
        </span>
      ) : null}
      <h3 className="[hyphens:manual] text-2xl font-semibold text-legis-ink">
        {pkg.label}
      </h3>
      <p className="mt-1 text-base text-legis-muted">
        {PLANS.tagline[pkg.code]}
      </p>

      <div className="mt-6">
        {cents === null ? (
          <p className="text-lg text-legis-muted">Valor não publicado</p>
        ) : cents === 0 ? (
          <p className="text-4xl font-semibold text-legis-ink">Grátis</p>
        ) : (
          <p className="text-4xl font-semibold text-legis-ink">
            {formatBRL(cents)}
            <span className="text-base text-legis-muted">
              {cycle === "monthly" ? " /mês" : " /ano"}
            </span>
          </p>
        )}
        {cycle === "yearly" && cents ? (
          <p className="mt-1 text-sm text-legis-muted">
            equivale a {formatBRL(Math.round(cents / 12))} por mês
          </p>
        ) : null}
        {savings ? (
          <p className="mt-2 inline-block rounded-full bg-legis-canvas px-3 py-1 text-sm text-legis-green">
            Economia de {formatBRL(savings.cents)} por ano ({savings.percent}%)
          </p>
        ) : null}
      </div>

      <ul className="mt-6 flex-1 space-y-3">
        {limits.map((text) => (
          <Bullet key={text}>{text}</Bullet>
        ))}
        {modules.map((module) => (
          <Bullet key={module.label} muted={module.planned}>
            {module.label}
            {module.planned ? " (em breve)" : ""}
          </Bullet>
        ))}
        {oabAddon && !includesOabMonitoring(pkg) ? (
          <li className="flex gap-2 text-base leading-snug text-legis-muted">
            <Plus className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>
              Publicações pela OAB: opcional, {formatBRL(oabAddon.monthlyCents)}
              /mês por OAB
            </span>
          </li>
        ) : null}
      </ul>

      {url ? (
        <a
          href={url}
          onClick={(event) => {
            trackLandingInteraction("select_plan", {
              plan_name: pkg.label,
              cycle,
            });
            const tracked = trackLandingSubscribe({
              plano: pkg.code === "free" ? "basic" : pkg.code,
              ciclo: cycle,
            });
            if (
              !tracked ||
              !shouldDelaySubscribeNavigation({
                button: event.button,
                metaKey: event.metaKey,
                ctrlKey: event.ctrlKey,
                shiftKey: event.shiftKey,
                target: event.currentTarget.target || null,
              })
            ) {
              return;
            }
            event.preventDefault();
            const href = event.currentTarget.href;
            window.setTimeout(() => {
              window.location.assign(href);
            }, SUBSCRIBE_NAVIGATION_DELAY_MS);
          }}
          className={`mt-8 inline-flex min-h-[48px] items-center justify-center rounded-xl px-6 py-3 text-base transition ${FOCUS} ${
            featured
              ? "bg-legis-gold text-legis-navy-dark hover:bg-legis-gold-light"
              : "bg-legis-navy text-neutral-white hover:bg-legis-navy-hover"
          }`}
        >
          Assinar {pkg.label}
        </a>
      ) : (
        <span
          aria-disabled="true"
          className="mt-8 inline-flex min-h-[48px] items-center justify-center rounded-xl bg-neutral-light px-6 py-3 text-base text-legis-muted"
        >
          Contratação indisponível
        </span>
      )}
    </li>
  );
}

function Bullet({
  children,
  muted = false,
}: {
  children: React.ReactNode;
  muted?: boolean;
}) {
  return (
    <li
      className={`flex gap-2 text-base leading-snug ${
        muted ? "text-legis-muted" : "text-legis-ink"
      }`}
    >
      <CheckCircle2
        className="mt-0.5 h-5 w-5 shrink-0 text-legis-green"
        aria-hidden="true"
      />
      <span>{children}</span>
    </li>
  );
}
