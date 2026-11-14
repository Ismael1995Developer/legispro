/**
 * Seções da landing do Legispro (Feature-032.2). Server Components, sem
 * navbar e sem script de terceiros. Cuidados com o `globals.css` herdado:
 * - `text-neutral-white` no lugar de `text-white` (a classe `.text-white` ganha
 *   sombra preta forçada) e `bg-legis-navy-dark` no lugar de `bg-primary`
 *   (`.bg-primary a` força link branco sublinhado);
 * - nada de `<footer>` (`footer, footer *` fica com cor clara forçada) nem de
 *   `<header>` (vira branco, fixo no topo e com sombra, por regra global).
 */

import Image from "next/image";
import {
  Archive,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  FileStack,
  FolderKanban,
  Layers,
  Scale,
  SearchX,
  Timer,
  UsersRound,
  Wallet,
} from "lucide-react";
import { BRAND } from "@/config/brand";
import type { LandingOffer } from "@/lib/landing/offer";
import { formatBRL } from "@/lib/landing/offer";
import {
  ADDONS,
  FAQ,
  FEATURES,
  FINAL_CTA,
  HERO,
  MONITORING,
  PROBLEMS,
  STEPS,
} from "./content";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-legis-gold-light";
const BTN_PRIMARY = `inline-flex min-h-[48px] items-center justify-center rounded-xl bg-legis-gold px-6 py-3 text-base text-legis-navy-dark transition motion-safe:hover:-translate-y-0.5 hover:bg-legis-gold-light ${FOCUS}`;
const BTN_SECONDARY = `inline-flex min-h-[48px] items-center justify-center rounded-xl border border-legis-mist/40 px-6 py-3 text-base text-neutral-white transition hover:border-legis-gold-light hover:text-legis-gold-light ${FOCUS}`;

const SECTION = "px-4 py-16 sm:px-6 sm:py-24 scroll-mt-4";
const INNER = "mx-auto w-full max-w-6xl";
const H2 = "[hyphens:manual] text-3xl font-semibold tracking-tight sm:text-4xl";

/* ------------------------------------------------------------------ */
/* Mockup ilustrativo (nunca dado real)                                */
/* ------------------------------------------------------------------ */

const MOCK_ROWS = [
  {
    numero: "0000000-00.0000.0.00.0000",
    info: "Última publicação: dd/mm/aaaa",
    status: "Sincronizado",
  },
  {
    numero: "0000000-00.0000.0.00.0001",
    info: "Última publicação: dd/mm/aaaa",
    status: "Sincronizado",
  },
  {
    numero: "0000000-00.0000.0.00.0002",
    info: "Aguardando triagem",
    status: "Nova publicação",
  },
] as const;

function ProcessMockup({ compact = false }: { compact?: boolean }) {
  return (
    <figure
      className="rounded-2xl border border-legis-mist/30 bg-neutral-cream p-4 shadow-2xl sm:p-5"
      aria-label={MONITORING.mockLabel}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-legis-ink">Processos</span>
        <span className="rounded-full bg-neutral-light px-2.5 py-1 text-xs text-legis-muted">
          Última sincronização: dd/mm/aaaa
        </span>
      </div>
      <ul className="space-y-2">
        {(compact ? MOCK_ROWS.slice(0, 2) : MOCK_ROWS).map((row) => (
          <li
            key={row.numero}
            className="flex items-center justify-between gap-3 rounded-xl border border-neutral-light bg-neutral-white px-3 py-2.5"
          >
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-legis-ink">
                {row.numero}
              </span>
              <span className="block truncate text-xs text-legis-muted">
                {row.info}
              </span>
            </span>
            <span className="shrink-0 rounded-full bg-legis-canvas px-2.5 py-1 text-xs text-legis-blue">
              {row.status}
            </span>
          </li>
        ))}
      </ul>
      <figcaption className="mt-3 text-center text-xs text-legis-muted">
        {MONITORING.mockLabel}
      </figcaption>
    </figure>
  );
}

/* ------------------------------------------------------------------ */
/* 01 — Hero                                                           */
/* ------------------------------------------------------------------ */

export function LandingHero() {
  return (
    <section
      aria-label="Apresentação do LegisPro"
      className="relative overflow-hidden bg-legis-navy-dark px-4 pb-16 pt-8 sm:px-6 sm:pb-24"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(60rem 30rem at 85% -10%, rgba(201,162,39,0.18), transparent 60%), radial-gradient(40rem 24rem at -10% 110%, rgba(29,78,137,0.45), transparent 60%)",
        }}
      />
      <div className={`${INNER} relative`}>
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex rounded-xl bg-neutral-white p-1.5">
            <Image
              src={BRAND.logo}
              alt="LegisPro"
              width={BRAND.logoWidth}
              height={BRAND.logoHeight}
              className="h-12 w-auto sm:h-14"
              priority
            />
          </span>
          <a
            href="/painel/login"
            className={`rounded-lg px-3 py-2 text-sm text-legis-mist underline-offset-4 hover:text-legis-gold-light hover:underline ${FOCUS}`}
          >
            Já é cliente? Entrar
          </a>
        </div>

        <div className="mt-12 grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <h1 className="[hyphens:manual] text-4xl font-semibold leading-tight tracking-tight text-neutral-white sm:text-5xl">
              {HERO.title}
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-legis-mist">
              {HERO.subtitle}
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a href="#planos" className={BTN_PRIMARY}>
                Conhecer os planos
              </a>
              <a href="#funcionalidades" className={BTN_SECONDARY}>
                Explorar funcionalidades
              </a>
            </div>
            <ul
              className="mt-8 flex flex-wrap gap-2"
              aria-label="Áreas do sistema"
            >
              {HERO.areas.map((area) => (
                <li
                  key={area}
                  className="rounded-full border border-legis-mist/30 px-3 py-1 text-sm text-legis-mist"
                >
                  {area}
                </li>
              ))}
            </ul>
          </div>
          <div className="lg:pl-4">
            <ProcessMockup compact />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 02 — Problemas                                                      */
/* ------------------------------------------------------------------ */

const PROBLEM_ICONS = [Layers, SearchX, CalendarClock, Archive, Wallet, Timer];

export function LandingProblems() {
  return (
    <section
      className={`${SECTION} bg-legis-canvas`}
      aria-labelledby="problemas"
    >
      <div className={INNER}>
        <h2 id="problemas" className={`${H2} max-w-3xl text-legis-ink`}>
          {PROBLEMS.title}
        </h2>
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PROBLEMS.items.map((item, i) => {
            const Icon = PROBLEM_ICONS[i] ?? Layers;
            return (
              <li
                key={item.title}
                className="rounded-2xl border border-neutral-light bg-neutral-white p-6"
              >
                <Icon className="h-7 w-7 text-legis-blue" aria-hidden="true" />
                <h3 className="[hyphens:manual] mt-4 text-lg font-semibold text-legis-ink">
                  {item.title}
                </h3>
                <p className="mt-2 text-base leading-relaxed text-legis-muted">
                  {item.text}
                </p>
              </li>
            );
          })}
        </ul>
        <p className="mt-10 max-w-3xl text-xl text-legis-navy">
          {PROBLEMS.closing}
        </p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 03 — Funcionalidades                                                */
/* ------------------------------------------------------------------ */

const FEATURE_ICONS = [
  Scale,
  FolderKanban,
  CalendarClock,
  UsersRound,
  FileStack,
  Wallet,
];

export function LandingFeatures() {
  return (
    <section
      id="funcionalidades"
      className={`${SECTION} bg-neutral-white`}
      aria-labelledby="funcionalidades-titulo"
    >
      <div className={INNER}>
        <h2
          id="funcionalidades-titulo"
          className={`${H2} max-w-3xl text-legis-ink`}
        >
          {FEATURES.title}
        </h2>
        <ul className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.items.map((item, i) => {
            const Icon = FEATURE_ICONS[i] ?? Scale;
            return (
              <li
                key={item.title}
                className="rounded-2xl border border-neutral-light bg-legis-canvas p-6"
              >
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-legis-navy">
                  <Icon
                    className="h-6 w-6 text-legis-gold-light"
                    aria-hidden="true"
                  />
                </span>
                <h3 className="[hyphens:manual] mt-4 text-lg font-semibold text-legis-ink">
                  {item.title}
                </h3>
                <ul className="mt-3 space-y-2">
                  {item.points.map((point) => (
                    <li
                      key={point}
                      className="flex gap-2 text-base leading-snug text-legis-muted"
                    >
                      <CheckCircle2
                        className="mt-0.5 h-5 w-5 shrink-0 text-legis-green"
                        aria-hidden="true"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 04 — Destaque: acompanhamento processual                            */
/* ------------------------------------------------------------------ */

export function LandingMonitoring() {
  return (
    <section
      className={`${SECTION} bg-legis-navy-dark`}
      aria-labelledby="monitoramento"
    >
      <div className={`${INNER} grid items-center gap-12 lg:grid-cols-2`}>
        <div>
          <h2 id="monitoramento" className={`${H2} text-neutral-white`}>
            {MONITORING.title}
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-legis-mist">
            {MONITORING.subtitle}
          </p>
          <ul className="mt-8 space-y-3">
            {MONITORING.bullets.map((bullet) => (
              <li key={bullet} className="flex gap-3 text-base text-legis-mist">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-legis-gold-light"
                  aria-hidden="true"
                />
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
          <p className="mt-8 rounded-xl border border-legis-mist/30 p-4 text-sm leading-relaxed text-legis-mist">
            {MONITORING.notice}
          </p>
        </div>
        <ProcessMockup />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 05 — Como funciona                                                  */
/* ------------------------------------------------------------------ */

export function LandingSteps() {
  return (
    <section
      className={`${SECTION} bg-legis-canvas`}
      aria-labelledby="como-funciona"
    >
      <div className={INNER}>
        <h2 id="como-funciona" className={`${H2} text-legis-ink`}>
          {STEPS.title}
        </h2>
        <ol className="mt-12 grid gap-6 md:grid-cols-3">
          {STEPS.items.map((step, i) => (
            <li
              key={step.title}
              className="relative rounded-2xl border border-neutral-light bg-neutral-white p-6"
            >
              <span
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-legis-navy text-lg text-legis-gold-light"
                aria-hidden="true"
              >
                {i + 1}
              </span>
              <h3 className="[hyphens:manual] mt-4 text-lg font-semibold text-legis-ink">
                {step.title}
              </h3>
              <p className="mt-2 text-base leading-relaxed text-legis-muted">
                {step.text}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 07 — Recursos adicionais                                            */
/* ------------------------------------------------------------------ */

export function LandingAddons({ offer }: { offer: LandingOffer | null }) {
  const addons = offer?.addons ?? [];
  return (
    <section
      className={`${SECTION} bg-neutral-white`}
      aria-labelledby="adicionais"
    >
      <div className={INNER}>
        <h2 id="adicionais" className={`${H2} max-w-3xl text-legis-ink`}>
          {ADDONS.title}
        </h2>
        <p className="mt-4 max-w-2xl text-lg text-legis-muted">{ADDONS.text}</p>
        {addons.length > 0 ? (
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {addons.map((addon) => (
              <li
                key={addon.key}
                className="rounded-2xl border border-neutral-light bg-legis-canvas p-5"
              >
                <h3 className="[hyphens:manual] text-base font-semibold text-legis-ink">
                  {addon.label}
                </h3>
                {addon.summary ? (
                  <p className="mt-1 text-sm text-legis-muted">
                    {addon.summary}
                  </p>
                ) : null}
                <p className="mt-3 text-lg text-legis-navy">
                  {formatBRL(addon.monthlyCents)}
                  <span className="text-sm text-legis-muted"> /mês</span>
                </p>
              </li>
            ))}
          </ul>
        ) : (
          // Sem extras publicados: só o conceito, sem preço.
          <ul className="mt-10 flex flex-wrap gap-3">
            {ADDONS.concept.map((item) => (
              <li
                key={item}
                className="rounded-full border border-neutral-light bg-legis-canvas px-4 py-2 text-base text-legis-navy"
              >
                {item}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 08 — FAQ                                                            */
/* ------------------------------------------------------------------ */

export function LandingFaq() {
  return (
    <section className={`${SECTION} bg-legis-canvas`} aria-labelledby="faq">
      <div className="mx-auto w-full max-w-3xl">
        <h2 id="faq" className={`${H2} text-legis-ink`}>
          Perguntas frequentes
        </h2>
        <div className="mt-10 space-y-3">
          {FAQ.map((item) => (
            <details
              key={item.q}
              className="group rounded-2xl border border-neutral-light bg-neutral-white open:shadow-sm"
            >
              <summary
                className={`flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-4 text-base text-legis-ink marker:content-none ${FOCUS}`}
              >
                <span className="font-semibold">{item.q}</span>
                <ChevronDown
                  className="h-5 w-5 shrink-0 text-legis-blue transition group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <p className="px-5 pb-5 text-base leading-relaxed text-legis-muted">
                {item.a}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 09 — CTA final + 10 — Rodapé                                        */
/* ------------------------------------------------------------------ */

export function LandingFinalCta() {
  return (
    <section
      className={`${SECTION} bg-legis-navy-dark text-center`}
      aria-labelledby="cta-final"
    >
      <div className="mx-auto max-w-3xl">
        <h2 id="cta-final" className={`${H2} text-neutral-white`}>
          {FINAL_CTA.title}
        </h2>
        <p className="mt-5 text-lg leading-relaxed text-legis-mist">
          {FINAL_CTA.text}
        </p>
        <a href="#planos" className={`${BTN_PRIMARY} mt-8`}>
          Escolher meu plano
        </a>
      </div>
    </section>
  );
}

/** Rodapé mínimo. Não usa a tag de rodapé (cor forçada pelo CSS global herdado). */
export function LandingFooter({ legalBase }: { legalBase: string | null }) {
  const year = new Date().getFullYear();
  return (
    <div className="border-t border-legis-mist/20 bg-legis-navy-dark px-4 py-8 sm:px-6">
      <div
        className={`${INNER} flex flex-col items-center justify-between gap-4 text-sm text-legis-mist sm:flex-row`}
      >
        <p>© {year} LegisPro. Todos os direitos reservados.</p>
        {legalBase ? (
          // Lista de documentos legais, não um menu: a página não tem navbar.
          <ul className="flex gap-6" aria-label="Documentos legais">
            <li>
              <a
                href={`${legalBase}/politicas/termos`}
                className={`rounded px-1 py-2 hover:text-legis-gold-light hover:underline ${FOCUS}`}
              >
                Termos de Uso
              </a>
            </li>
            <li>
              <a
                href={`${legalBase}/politicas/privacidade`}
                className={`rounded px-1 py-2 hover:text-legis-gold-light hover:underline ${FOCUS}`}
              >
                Política de Privacidade
              </a>
            </li>
          </ul>
        ) : null}
      </div>
    </div>
  );
}
