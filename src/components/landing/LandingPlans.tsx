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
import { CheckCircle2 } from "lucide-react";
import {
  shouldDelaySubscribeNavigation,
  SUBSCRIBE_NAVIGATION_DELAY_MS,
  trackLandingSubscribe,
} from "@/lib/landing/meta-attribution";
import {
  annualSavings,
  formatBRL,
  hasModule,
  packageLimits,
  priceFor,
  subscribeUrl,
  trialAnnouncement,
  type BillingCycle,
  type LandingPackage,
  type OfferResult,
} from "@/lib/landing/offer";
import { trackLandingInteraction } from "@/lib/landing/landing-events";
import { PLAN_MATRIX, PLANS, trialNote } from "./content";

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
          className="[hyphens:manual] text-3xl font-semibold tracking-tight text-legis-ink sm:text-4xl"
        >
          {PLANS.title}
        </h2>
        {result.status === "ok" ? (
          <PlansGrid
            packages={result.offer.packages}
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
        Por segurança, não exibimos valores que não foram confirmados. Tente
        novamente em instantes.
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
  packages,
  base,
  trial,
}: {
  packages: LandingPackage[];
  base: string | null;
  trial: ReturnType<typeof trialAnnouncement>;
}) {
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  // O anual só é oferecido se algum plano o publica.
  const hasYearly = packages.some((p) => p.yearlyCents !== null);

  return (
    <>
      <p className="mt-4 max-w-2xl text-lg text-legis-muted">
        {PLANS.subtitle}
      </p>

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
          <PlanCard key={pkg.code} pkg={pkg} cycle={cycle} base={base} />
        ))}
      </ul>
      <PlanMatrix packages={packages} />
    </>
  );
}

function offerModules(pkg: LandingPackage) {
  return pkg.modules.flatMap((module) => {
    if (!/sij/i.test(module.label)) return [module];
    if (pkg.code === "free") return [];
    return [{ ...module, label: "Monitoramento de processos pela OAB" }];
  });
}

function cardModules(pkg: LandingPackage) {
  const modules = offerModules(pkg);
  const showsOabMonitoring =
    pkg.code !== "free" &&
    hasModule(pkg, "Processos") &&
    !modules.some(
      (module) => module.label === "Monitoramento de processos pela OAB",
    );
  return showsOabMonitoring
    ? [
        ...modules,
        { label: "Monitoramento de processos pela OAB", planned: false },
      ]
    : modules;
}

function PlanMatrix({ packages }: { packages: LandingPackage[] }) {
  const rows = [
    ...new Set(
      packages.flatMap((pkg) =>
        offerModules(pkg).map((module) => module.label),
      ),
    ),
  ];
  if (rows.length === 0) return null;

  return (
    <div className="mt-12 overflow-x-auto">
      <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
        <caption className="mb-4 text-left text-2xl font-semibold text-legis-ink">
          {PLAN_MATRIX.title}
        </caption>
        <thead>
          <tr className="border-b border-neutral-light">
            <th scope="col" className="py-3 pr-4 font-semibold text-legis-ink">
              {PLAN_MATRIX.resource}
            </th>
            {packages.map((pkg) => (
              <th
                key={pkg.code}
                scope="col"
                className="px-3 py-3 font-semibold text-legis-ink"
              >
                {pkg.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((label) => (
            <tr key={label} className="border-b border-neutral-light">
              <th scope="row" className="py-3 pr-4 font-medium text-legis-navy">
                {label}
              </th>
              {packages.map((pkg) => {
                const found = offerModules(pkg).find(
                  (item) => item.label === label,
                );
                const text = !found
                  ? PLAN_MATRIX.absent
                  : found.planned
                    ? PLAN_MATRIX.planned
                    : PLAN_MATRIX.included;
                return (
                  <td key={pkg.code} className="px-3 py-3 text-legis-muted">
                    {text}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlanCard({
  pkg,
  cycle,
  base,
}: {
  pkg: LandingPackage;
  cycle: BillingCycle;
  base: string | null;
}) {
  const featured = pkg.code === "plus";
  const cents = priceFor(pkg, cycle);
  const savings = cycle === "yearly" ? annualSavings(pkg) : null;
  const url = cents === null ? null : subscribeUrl(base, pkg.code, cycle);
  const limits = packageLimits(pkg);
  const modules = cardModules(pkg);

  return (
    <li
      className={`relative flex flex-col rounded-2xl border bg-neutral-white p-6 sm:p-8 ${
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
      </ul>

      {url ? (
        <a
          href={url}
          onClick={(event) => {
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
