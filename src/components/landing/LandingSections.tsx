/**
 * Seções da landing do Legispro. Server Components, sem navbar.
 * Cuidados com o `globals.css` herdado:
 * - `text-neutral-white` no lugar de `text-white`;
 * - nada de `<footer>` nem de `<header>`.
 */

import Image from "next/image";
import { LandingCookieSettings } from "./LandingConsent";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import WaitlistForm from "./WaitlistForm";
import type { PublicWaitlist } from "@/lib/landing/waitlist";
import { BRAND } from "@/config/brand";
import type { LandingOffer, TrialAnnouncement } from "@/lib/landing/offer";
import { addonSummary, formatBRL, oabAvailability } from "@/lib/landing/offer";
import MonitoringDemo from "./MonitoringDemo";
import { CampaignLink } from "./CampaignLink";
import { ModuleShowcaseLazy } from "./ModuleShowcaseLazy";
import { WhatsAppDemoLink } from "./WhatsAppDemoLink";
import { MODULE_ICONS } from "./module-icons";
import {
  LandingTrialBadge,
  LandingTrialFaqAnswer,
  LandingTrialNote,
  TrialCta,
} from "./LandingTrialCta";
import {
  ADDONS,
  AUDIENCE,
  BENTO,
  COMPARE,
  COMPANY,
  CONTACT_EMAIL,
  FAQ,
  FEATURE_LINKS,
  FINAL_CTA,
  HERO,
  HERO_DEMO,
  IMPORT_FIELDS,
  MODULES,
  MONITORING,
  OBJECTIONS,
  SERVICES,
  STEPS,
  TRUST,
  WAITLIST,
} from "./content";

/** Cartão que sobe de leve ao passar o mouse (sem efeito com movimento reduzido). */
const LIFT = "land-lift land-reveal";

export const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-legis-gold-light";
export const BTN_PRIMARY = `inline-flex min-h-12 shrink-0 whitespace-nowrap items-center justify-center rounded-xl bg-legis-gold px-6 py-3 text-base text-legis-navy-dark transition hover:bg-legis-gold-light ${FOCUS}`;
export const BTN_SECONDARY = `inline-flex min-h-12 items-center justify-center rounded-xl border border-legis-mist/40 text-center px-6 py-3 text-base text-neutral-white transition hover:border-legis-gold-light hover:text-legis-gold-light ${FOCUS}`;
const BTN_QUIET = `inline-flex min-h-12 items-center justify-center rounded-xl border border-legis-navy/20 px-6 py-3 text-base text-legis-navy transition hover:border-legis-gold ${FOCUS}`;

const TEXT_LINK = `inline-flex min-h-11 items-center rounded text-sm font-semibold text-legis-navy underline-offset-4 hover:underline ${FOCUS}`;

/** Mesma caixa do botão de cookies: os itens do rodapé ficam na mesma linha. */
const FOOTER_LINK = `inline-flex min-h-11 items-center rounded px-1 hover:text-legis-gold-light hover:underline ${FOCUS}`;

export const SECTION = "scroll-mt-4 px-4 py-16 sm:px-6 sm:py-24";
export const INNER = "mx-auto w-full max-w-6xl";
export const H2 =
  "land-reveal [hyphens:manual] text-3xl font-semibold tracking-tight sm:text-4xl";

function HeroDemo() {
  return (
    <figure className="land-rise land-float rounded-2xl bg-neutral-white p-4 text-legis-ink shadow-2xl ring-1 ring-white/10 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <span>
          <span className="block text-base font-semibold">
            {HERO_DEMO.title}
          </span>
          <span className="block text-xs text-legis-muted">
            {HERO_DEMO.sync}
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs text-emerald-800">
          <span className="relative flex h-2 w-2" aria-hidden="true">
            <span className="land-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-600" />
          </span>
          {HERO_DEMO.status}
        </span>
      </div>
      <ul className="mt-4 grid grid-cols-3 gap-2">
        {HERO_DEMO.stats.map((stat) => (
          <li key={stat.label} className="rounded-xl bg-legis-canvas px-2 py-3">
            <span className="block text-2xl font-semibold text-legis-navy">
              {stat.value}
            </span>
            <span className="block text-xs text-legis-muted">{stat.label}</span>
          </li>
        ))}
      </ul>
      <ul className="mt-4 divide-y divide-neutral-light">
        {HERO_DEMO.rows.map((row) => (
          <li
            key={row.title}
            className="flex items-center justify-between gap-3 py-2.5"
          >
            <span>
              <span className="block text-sm font-semibold">{row.title}</span>
              <span className="block text-xs text-legis-muted">
                {row.detail}
              </span>
            </span>
            <span aria-hidden="true" className="text-legis-muted">
              ›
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

/** Barra do topo. `home` é "" na própria home e "/" nas outras páginas. */
export function LandingTopBar({ home = "" }: { home?: "" | "/" }) {
  const logo = (
    <Image
      src={BRAND.logo}
      alt="LegisPro"
      width={BRAND.logoWidth}
      height={BRAND.logoHeight}
      className="h-10 w-auto sm:h-12"
      priority
    />
  );
  return (
    <div className="sticky top-2 z-20 flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-legis-navy-dark/80 px-3 py-2 backdrop-blur sm:top-3 sm:px-4">
      {home ? (
        <CampaignLink
          href={home}
          className={`inline-flex rounded-xl bg-neutral-white p-1.5 ${FOCUS}`}
        >
          {logo}
        </CampaignLink>
      ) : (
        <span className="inline-flex rounded-xl bg-neutral-white p-1.5">
          {logo}
        </span>
      )}
      <span className="flex items-center gap-3">
        <CampaignLink
          href={`${home}#planos`}
          className={`hidden min-h-11 items-center rounded-lg px-3 text-sm text-legis-mist hover:text-legis-gold-light sm:inline-flex ${FOCUS}`}
        >
          Planos
        </CampaignLink>
        <a
          href="/painel/login"
          className={`inline-flex min-h-11 items-center rounded-lg px-3 text-sm text-legis-mist underline-offset-4 hover:text-legis-gold-light hover:underline ${FOCUS}`}
        >
          Entrar
        </a>
      </span>
    </div>
  );
}

export function LandingHero({
  trial = "unknown",
  base = null,
  offer = null,
}: {
  trial?: TrialAnnouncement;
  /** Base da LeadForge (Feature-074: destino de "Testar grátis"). */
  base?: string | null;
  /** Diz em quais planos entra o monitoramento pela OAB. */
  offer?: LandingOffer | null;
}) {
  const oab = oabAvailability(offer);
  return (
    <section
      aria-label="Apresentação do LegisPro"
      className="land-hero relative overflow-hidden bg-legis-navy-dark px-4 pb-10 pt-4 sm:px-6 sm:pb-24 sm:pt-6"
    >
      <div className={`${INNER} relative`}>
        <LandingTopBar />

        <div className="mt-4 grid items-center gap-8 sm:mt-10 sm:gap-10 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="land-rise">
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-legis-gold-light">
              {HERO.eyebrow}
            </p>
            <h1 className="[hyphens:manual] mt-2 text-3xl font-semibold leading-tight tracking-tight text-neutral-white sm:mt-4 sm:text-5xl lg:text-6xl">
              {HERO.title}
            </h1>
            <LandingTrialBadge
              initial={trial}
              className="mt-4 inline-flex items-center gap-2 rounded-full border border-legis-gold/50 bg-legis-gold/10 px-3 py-1 text-sm font-semibold text-legis-gold-light"
            />
            <p className="mt-3 max-w-2xl text-lg leading-relaxed text-neutral-white/90 sm:mt-5 sm:text-xl">
              {HERO.lead}
            </p>
            <p className="mt-2 hidden max-w-2xl text-base leading-relaxed text-legis-mist sm:mt-3 sm:block">
              {HERO.subtitle}
            </p>
            <div className="mt-5 flex flex-col gap-3 sm:mt-8 sm:flex-row">
              <TrialCta
                initial={trial}
                base={base}
                className={`${BTN_PRIMARY} land-cta font-semibold shadow-lg shadow-legis-gold/20`}
                describedBy="trial-note"
                placement="hero"
              />
              <WhatsAppDemoLink placement="hero" className={BTN_SECONDARY} />
            </div>
            {oab ? (
              <p className="mb-0 mt-4 max-w-xl text-sm leading-relaxed text-legis-mist">
                {oab}
              </p>
            ) : null}
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-legis-mist">
              {HERO.proof.map((item) => (
                <li key={item} className="inline-flex items-center gap-1.5">
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-legis-gold-light"
                    aria-hidden="true"
                  />
                  {item}
                </li>
              ))}
            </ul>
            <LandingTrialNote
              id="trial-note"
              initial={trial}
              className="mt-4 max-w-xl text-xs leading-relaxed text-legis-mist/80"
            />
          </div>
          <HeroDemo />
        </div>
      </div>
    </section>
  );
}

export function LandingMonitoring() {
  return (
    <section
      id="monitoramento"
      className={`${SECTION} bg-legis-canvas`}
      aria-labelledby="monitoramento-titulo"
    >
      <div
        className={`${INNER} grid items-start gap-10 lg:grid-cols-[0.9fr_1.1fr]`}
      >
        <div>
          <h2 id="monitoramento-titulo" className={`${H2} text-legis-ink`}>
            {MONITORING.title}
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-legis-muted">
            {MONITORING.subtitle}
          </p>
          <h3 className="mt-8 text-base font-semibold text-legis-ink">
            {MONITORING.fieldsTitle}
          </h3>
          <ul className="mt-3 space-y-2">
            {IMPORT_FIELDS.map((field) => (
              <li key={field} className="flex gap-2 text-sm text-legis-navy">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-legis-green"
                  aria-hidden="true"
                />
                <span>{field}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-legis-muted">
            {MONITORING.fieldsNote}
          </p>
          <p className="mt-6 rounded-xl border border-neutral-light bg-neutral-white p-4 text-sm leading-relaxed text-legis-muted">
            {MONITORING.notice}
          </p>
          <ul className="mt-4 space-y-1">
            <li>
              <CampaignLink
                href="/funcionalidades/monitoramento-publicacoes-oab"
                className={TEXT_LINK}
              >
                Como funciona o monitoramento de publicações pela OAB
              </CampaignLink>
            </li>
            <li>
              <CampaignLink
                href="/funcionalidades/controle-de-prazos-juridicos"
                className={TEXT_LINK}
              >
                Como controlar prazos jurídicos sem planilhas
              </CampaignLink>
            </li>
          </ul>
        </div>
        <MonitoringDemo />
      </div>
    </section>
  );
}

export function LandingShowcase() {
  return (
    <section
      id="em-funcionamento"
      className={`${SECTION} bg-neutral-white`}
      aria-labelledby="funcionamento-titulo"
    >
      <div className={INNER}>
        <h2
          id="funcionamento-titulo"
          className={`${H2} max-w-3xl text-legis-ink`}
        >
          Conheça por dentro a plataforma que organiza sua advocacia.
        </h2>
        <p className="mt-4 max-w-2xl text-lg text-legis-muted">
          Clique em um módulo e veja como ele entra na rotina do escritório.
        </p>
        <div className="land-reveal mt-12">
          <ModuleShowcaseLazy />
        </div>
      </div>
    </section>
  );
}

export function LandingBento() {
  const main =
    MODULES.find((item) => item.id === "monitoramento") ?? MODULES[0];
  const rest = MODULES.filter((item) => item.id !== main.id);
  const MainIcon = MODULE_ICONS[main.id];
  return (
    <section
      className={`${SECTION} bg-legis-canvas`}
      aria-labelledby="ecossistema"
    >
      <div className={INNER}>
        <h2 id="ecossistema" className={`${H2} text-legis-ink`}>
          {BENTO.title}
        </h2>
        <p className="mt-4 max-w-2xl text-lg text-legis-muted">{BENTO.lead}</p>
        {/* 4 colunas: o destaque ocupa 3 linhas da 1ª e os outros 9 fecham a grade, sem sobra. */}
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <li className="flex flex-col rounded-2xl border-b-4 border-legis-gold bg-legis-navy p-6 text-neutral-white sm:col-span-2 lg:col-span-1 lg:row-span-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-legis-gold-light">
              <MainIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="mb-0 mt-5 text-2xl font-semibold">{main.title}</h3>
            <span className="mt-3 block text-sm leading-relaxed text-legis-mist">
              {main.text}
            </span>
            <ul className="mt-6 space-y-2 lg:mt-auto lg:pt-6">
              {main.mock.map((line) => (
                <li
                  key={line}
                  className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2.5 text-sm"
                >
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-legis-gold-light"
                    aria-hidden="true"
                  />
                  {line}
                </li>
              ))}
            </ul>
          </li>
          {rest.map((item) => {
            const Icon = MODULE_ICONS[item.id];
            return (
              <li
                key={item.id}
                className={`${LIFT} rounded-2xl border border-neutral-light bg-neutral-white p-5 sm:last:col-span-2 lg:last:col-span-1`}
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-legis-navy text-legis-gold-light">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 className="mb-0 mt-4 text-base font-semibold text-legis-ink">
                  {item.title}
                </h3>
                <span className="mt-1.5 block text-sm leading-relaxed text-legis-muted">
                  {item.text}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

export function LandingBeforeAfter() {
  return (
    <section
      className={`${SECTION} bg-neutral-white`}
      aria-labelledby="antes-depois"
    >
      <div className={INNER}>
        <h2 id="antes-depois" className={`${H2} max-w-3xl text-legis-ink`}>
          {COMPARE.title}
        </h2>
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          <div className="land-reveal rounded-2xl border border-neutral-light bg-legis-canvas p-6">
            <h3 className="text-lg font-semibold text-legis-ink">
              {COMPARE.beforeTitle}
            </h3>
            <ul className="mt-4 space-y-2">
              {COMPARE.before.map((item) => (
                <li key={item} className="text-base text-legis-muted">
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="land-reveal rounded-2xl border border-legis-navy/20 bg-legis-navy p-6 text-neutral-white">
            <h3 className="text-lg font-semibold">{COMPARE.afterTitle}</h3>
            <ul className="mt-4 space-y-2">
              {COMPARE.after.map((item) => (
                <li key={item} className="text-base text-legis-mist">
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

export function LandingAudience() {
  return (
    <section
      id="para-quem"
      className={`${SECTION} bg-legis-navy`}
      aria-labelledby="para-quem-titulo"
    >
      <div className={INNER}>
        <h2
          id="para-quem-titulo"
          className={`${H2} max-w-3xl text-neutral-white`}
        >
          {AUDIENCE.title}
        </h2>
        <p className="mt-4 max-w-2xl text-lg text-legis-mist">
          {AUDIENCE.lead}
        </p>
        <ul className="mt-10 grid gap-4 md:grid-cols-3">
          {AUDIENCE.items.map((item) => (
            <li
              key={item.title}
              className={`${LIFT} flex flex-col rounded-2xl border border-white/10 bg-white/5 p-6 text-neutral-white`}
            >
              <h3 className="text-xl font-semibold">{item.title}</h3>
              <p className="mt-3 flex-1 text-base leading-relaxed text-legis-mist">
                {item.text}
              </p>
              <ul className="mt-5 space-y-2">
                {item.points.map((point) => (
                  <li key={point} className="flex items-center gap-2 text-sm">
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-legis-gold-light"
                      aria-hidden="true"
                    />
                    {point}
                  </li>
                ))}
              </ul>
              {"href" in item ? (
                <CampaignLink
                  href={item.href}
                  className={`mt-3 inline-flex min-h-11 items-center rounded text-sm font-semibold text-legis-gold-light underline-offset-4 hover:underline ${FOCUS}`}
                >
                  {item.link}
                </CampaignLink>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function LandingServices({ offer }: { offer: LandingOffer | null }) {
  const services = offer?.services ?? [];
  if (services.length === 0) return null;
  return (
    <section
      id="implantacao"
      className={`${SECTION} bg-legis-canvas`}
      aria-labelledby="implantacao-titulo"
    >
      <div className={INNER}>
        <h2
          id="implantacao-titulo"
          className={`${H2} max-w-3xl text-legis-ink`}
        >
          {SERVICES.title}
        </h2>
        <p className="mt-4 max-w-2xl text-lg text-legis-muted">
          {SERVICES.text}
        </p>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((service) => (
            <li
              key={service.key}
              className={`${LIFT} rounded-2xl border border-neutral-light bg-neutral-white p-5`}
            >
              <h3 className="flex items-start gap-2 text-base font-semibold text-legis-ink">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-legis-green"
                  aria-hidden="true"
                />
                {service.label}
              </h3>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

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
        <ol className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {STEPS.items.map((step, index) => (
            <li
              key={step.title}
              className={`${LIFT} rounded-2xl border border-neutral-light bg-neutral-white p-6`}
            >
              <span
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-legis-navy text-lg text-legis-gold-light"
                aria-hidden="true"
              >
                {index + 1}
              </span>
              <h3 className="mt-4 text-lg font-semibold text-legis-ink">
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

export function LandingAddons({ offer }: { offer: LandingOffer | null }) {
  // Feature-074.9: extra fora de venda não é anunciado.
  const addons = (offer?.addons ?? []).filter((a) => a.onSale !== false);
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
                className={`${LIFT} rounded-2xl border border-neutral-light bg-legis-canvas p-5`}
              >
                <h3 className="text-base font-semibold text-legis-ink">
                  {addon.label}
                </h3>
                {addonSummary(addon) ? (
                  <p className="mt-1 text-sm text-legis-muted">
                    {addonSummary(addon)}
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

export function LandingWaitlist({ list }: { list: PublicWaitlist | null }) {
  if (!list?.open) return null;
  return (
    <section
      id="lista-espera"
      className={`${SECTION} bg-legis-canvas`}
      aria-labelledby="lista-espera-titulo"
    >
      <div className={`${INNER} grid items-start gap-10 lg:grid-cols-2`}>
        <div>
          <h2 id="lista-espera-titulo" className={`${H2} text-legis-ink`}>
            {WAITLIST.title}
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-legis-muted">
            {WAITLIST.lead}
          </p>
          <ul className="mt-8 space-y-3">
            {WAITLIST.items.map((item) => (
              <li
                key={item.title}
                className="rounded-2xl border border-neutral-light bg-neutral-white p-5"
              >
                <h3 className="text-base font-semibold text-legis-ink">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-legis-muted">
                  {item.text}
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-sm text-legis-muted">
            Quem já usa o sistema entra por aqui.{" "}
            <a
              href="/painel/login"
              className={`font-semibold text-legis-navy underline-offset-4 hover:underline ${FOCUS}`}
            >
              Entrar
            </a>
          </p>
        </div>
        <div className="rounded-2xl border border-neutral-light bg-neutral-white p-6 sm:p-8">
          <WaitlistForm list={list} />
        </div>
      </div>
    </section>
  );
}

/** Empresa, suporte e proteção dos dados. O CNPJ só aparece quando cadastrado. */
export function LandingTrust() {
  return (
    <section
      id="confianca"
      className={`${SECTION} bg-neutral-white`}
      aria-labelledby="confianca-titulo"
    >
      <div
        id="atendimento"
        className={`${INNER} grid scroll-mt-4 items-start gap-10 lg:grid-cols-[0.8fr_1.2fr]`}
      >
        <div>
          <h2 id="confianca-titulo" className={`${H2} text-legis-ink`}>
            {TRUST.title}
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-legis-muted">
            {TRUST.lead}
          </p>
          {COMPANY.cnpj ? (
            <p className="text-sm text-legis-muted">
              {COMPANY.name} · CNPJ {COMPANY.cnpj}
            </p>
          ) : null}
          <WhatsAppDemoLink
            placement="trust"
            className={`${BTN_QUIET} mt-3 text-center`}
          />
        </div>
        <ul className="grid gap-4 sm:grid-cols-2">
          {TRUST.items.map((item) => (
            <li
              key={item.title}
              className={`${LIFT} rounded-2xl border border-neutral-light bg-legis-canvas p-5`}
            >
              <h3 className="flex items-start gap-2 text-base font-semibold text-legis-ink">
                <ShieldCheck
                  className="mt-0.5 h-5 w-5 shrink-0 text-legis-green"
                  aria-hidden="true"
                />
                {item.title}
              </h3>
              <span className="mt-1.5 block text-base leading-relaxed text-legis-muted">
                {item.text}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function LandingObjections() {
  return (
    <section
      id="objecoes"
      className={`${SECTION} bg-legis-canvas`}
      aria-labelledby="objecoes-titulo"
    >
      <div className={INNER}>
        <h2 id="objecoes-titulo" className={`${H2} text-legis-ink`}>
          {OBJECTIONS.title}
        </h2>
        <ul className="mt-8 grid gap-4 md:grid-cols-2">
          {OBJECTIONS.items.map((item) => (
            <li
              key={item.title}
              className="land-reveal rounded-2xl border border-neutral-light bg-neutral-white p-5"
            >
              <h3 className="text-lg font-semibold text-legis-ink">
                {item.title}
              </h3>
              <p className="mb-0 mt-3 text-base leading-relaxed text-legis-muted">
                {item.text}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function LandingFaq({
  trial = "unknown",
}: {
  trial?: TrialAnnouncement;
}) {
  return (
    <section
      id="perguntas"
      className={`${SECTION} bg-legis-canvas`}
      aria-labelledby="perguntas-titulo"
    >
      <div className={`${INNER} max-w-3xl`}>
        <h2 id="perguntas-titulo" className={`${H2} text-legis-ink`}>
          Perguntas frequentes
        </h2>
        <div className="mt-8 space-y-3">
          {FAQ.map((item) => (
            <details
              key={item.q}
              className="land-reveal rounded-2xl border border-neutral-light bg-neutral-white"
            >
              <summary
                className={`cursor-pointer rounded-2xl p-4 text-base font-semibold text-legis-ink ${FOCUS}`}
              >
                {item.q}
              </summary>
              <p className="mb-0 px-4 pb-4 text-base leading-relaxed text-legis-muted">
                {item.q === "Como funciona o teste gratuito?" ? (
                  <LandingTrialFaqAnswer initial={trial} />
                ) : (
                  item.a
                )}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function LandingFinalCta({
  trial = "unknown",
  base = null,
}: {
  trial?: TrialAnnouncement;
  base?: string | null;
}) {
  return (
    <section
      className={`${SECTION} land-hero bg-legis-navy-dark text-center`}
      aria-labelledby="cta-final"
    >
      <div className="mx-auto max-w-3xl">
        <h2 id="cta-final" className={`${H2} text-neutral-white`}>
          {FINAL_CTA.title}
        </h2>
        <p className="mt-5 text-lg leading-relaxed text-legis-mist">
          {FINAL_CTA.text}
        </p>
        <div className="mt-8 flex flex-col items-center gap-3">
          <TrialCta
            initial={trial}
            base={base}
            className={`${BTN_PRIMARY} land-cta font-semibold`}
            placement="final"
          />
          <WhatsAppDemoLink placement="final" className={BTN_SECONDARY} />
        </div>
      </div>
    </section>
  );
}

/**
 * Não usa a tag de rodapé: o CSS global força a cor dela.
 * A folga embaixo deixa o botão fixo do WhatsApp fora dos links; a partir de
 * 1640px ele já cabe na margem lateral.
 */
export function LandingFooter({
  legalBase,
  home = "",
}: {
  legalBase: string | null;
  home?: "" | "/";
}) {
  const year = new Date().getFullYear();
  return (
    <div className="border-t border-legis-mist/20 bg-legis-navy-dark px-4 pb-20 pt-8 sm:px-6 sm:pb-24 min-[1640px]:pb-8">
      <ul
        className={`${INNER} mb-4 flex flex-wrap items-center justify-center gap-x-6 border-b border-legis-mist/10 pb-4 text-sm text-legis-mist xl:justify-start`}
        aria-label="Conheça mais"
      >
        {FEATURE_LINKS.map((item) => (
          <li key={item.href}>
            <CampaignLink href={item.href} className={FOOTER_LINK}>
              {item.label}
            </CampaignLink>
          </li>
        ))}
      </ul>
      <div
        className={`${INNER} flex flex-col items-center justify-between gap-4 text-sm text-legis-mist xl:flex-row`}
      >
        <p className="mb-0 text-center xl:text-left">
          © {year} LegisPro. Desenvolvido pela {COMPANY.name}
          {COMPANY.cnpj ? `, CNPJ ${COMPANY.cnpj}` : ""}.
        </p>
        <ul
          className="flex flex-wrap items-center justify-center gap-x-4 sm:gap-x-6 xl:justify-end"
          aria-label="Mapa da página"
        >
          <li>
            <CampaignLink href={`${home}#planos`} className={FOOTER_LINK}>
              Planos
            </CampaignLink>
          </li>
          <li>
            <a href="/painel/login" className={FOOTER_LINK}>
              Entrar
            </a>
          </li>
          <li>
            <a href={`mailto:${CONTACT_EMAIL}`} className={FOOTER_LINK}>
              Suporte
            </a>
          </li>
          <li>
            <LandingCookieSettings />
          </li>
          {legalBase ? (
            <>
              <li>
                <a
                  href={`${legalBase}/politicas/termos`}
                  className={FOOTER_LINK}
                >
                  Termos de Uso
                </a>
              </li>
              <li>
                <a
                  href={`${legalBase}/politicas/privacidade`}
                  className={FOOTER_LINK}
                >
                  Política de Privacidade
                </a>
              </li>
            </>
          ) : null}
        </ul>
      </div>
    </div>
  );
}
