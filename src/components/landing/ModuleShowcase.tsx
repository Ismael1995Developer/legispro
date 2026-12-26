"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Bell, Search } from "lucide-react";
import { BRAND } from "@/config/brand";
import { MODULES } from "./content";
import { MODULE_ICONS, MODULE_PATHS } from "./module-icons";
import { ModuleScreen } from "./ModuleScreens";
import { trackLandingInteraction } from "@/lib/landing/landing-events";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-legis-gold-light";

/**
 * A demonstração imita o painel: a sidebar azul-marinho é a lista de abas,
 * o topo tem a borda dourada e cada módulo mostra uma tela própria.
 * Sem `<nav>`/`<header>`: o `globals.css` estiliza essas tags na landing.
 * O texto de todos os módulos fica no HTML (painéis escondidos).
 */
export default function ModuleShowcase() {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const active = MODULES[current];

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches || paused) return;
    const timer = window.setInterval(() => {
      setCurrent((index) => (index + 1) % MODULES.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [paused]);

  const select = (index: number) => {
    setPaused(true);
    setCurrent(index);
    trackLandingInteraction("landing_module", {
      module: MODULES[index]!.id,
    });
  };

  return (
    <div>
      <div className="overflow-hidden rounded-2xl border border-neutral-light bg-neutral-white shadow-[0_40px_80px_-40px_rgba(10,30,66,0.55)]">
        {/* Barra do navegador */}
        <div
          className="flex items-center gap-3 border-b border-neutral-light bg-neutral-white px-4 py-2.5"
          aria-hidden="true"
        >
          <span className="flex gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
          </span>
          <span className="mx-auto w-full max-w-sm truncate rounded-md bg-legis-canvas px-3 py-1 text-center text-[12px] text-legis-muted">
            legispro · {MODULE_PATHS[active.id]}
          </span>
          <span className="hidden w-12 sm:block" />
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[14rem_minmax(0,1fr)]">
          {/* Sidebar do painel = abas */}
          <div className="min-w-0 bg-legis-navy lg:border-r lg:border-white/10">
            <div className="hidden h-14 items-center gap-2.5 border-b border-white/10 px-4 lg:flex">
              <span className="flex h-9 shrink-0 items-center rounded-lg bg-neutral-white px-1">
                <Image
                  src={BRAND.logo}
                  alt=""
                  width={BRAND.logoWidth}
                  height={BRAND.logoHeight}
                  className="h-8 w-auto"
                />
              </span>
              <span className="leading-tight">
                <span className="block text-sm font-bold text-neutral-white">
                  Legis<span className="text-legis-gold">Pro</span>
                </span>
                <span className="block text-[11px] text-legis-mist">
                  Painel de gestão
                </span>
              </span>
            </div>
            <div className="px-3 py-3 lg:py-4">
              <span className="mb-1.5 hidden px-3 text-[11px] font-semibold uppercase tracking-wider text-legis-mist/80 lg:block">
                Gestão
              </span>
              <div
                role="tablist"
                aria-label="Módulos do LegisPro"
                aria-orientation="vertical"
                className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible"
              >
                {MODULES.map((item, index) => {
                  const selected = index === current;
                  const Icon = MODULE_ICONS[item.id];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      id={`aba-${item.id}`}
                      aria-selected={selected}
                      aria-controls={`painel-${item.id}`}
                      tabIndex={selected ? 0 : -1}
                      onClick={() => select(index)}
                      onKeyDown={(event) => {
                        const step =
                          event.key === "ArrowDown" ||
                          event.key === "ArrowRight"
                            ? 1
                            : event.key === "ArrowUp" ||
                                event.key === "ArrowLeft"
                              ? -1
                              : 0;
                        if (!step) return;
                        event.preventDefault();
                        const next =
                          (index + step + MODULES.length) % MODULES.length;
                        select(next);
                        document
                          .getElementById(`aba-${MODULES[next].id}`)
                          ?.focus();
                      }}
                      className={`flex min-h-11 shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2.5 text-left text-sm transition-colors duration-200 motion-reduce:transition-none lg:w-full ${FOCUS} ${
                        selected
                          ? "bg-white/10 font-semibold text-legis-gold-light shadow-[inset_3px_0_0_#C9A227]"
                          : "font-medium text-legis-mist hover:bg-white/10 hover:text-neutral-white"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {item.title}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Área de conteúdo */}
          <div className="min-w-0 bg-legis-canvas">
            <div
              className="flex h-11 items-center gap-3 border-b-2 border-legis-gold sm:h-14 bg-legis-navy px-4 sm:px-6"
              aria-hidden="true"
            >
              <span className="hidden items-center gap-2 rounded-lg bg-white/10 px-3 py-1.5 text-[12px] text-legis-mist sm:flex">
                <Search className="h-3.5 w-3.5" />
                Pesquisar no escritório
              </span>
              <span className="ml-auto flex items-center gap-3">
                <span className="relative text-legis-mist">
                  <Bell className="h-4 w-4" />
                  <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-legis-gold" />
                </span>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-legis-gold text-[12px] font-bold text-legis-navy-dark">
                  AD
                </span>
              </span>
            </div>
            <div className="h-0.5 bg-white" aria-hidden="true">
              <div
                key={`${current}-${paused ? "pausa" : "anda"}`}
                className={`h-full bg-legis-gold/70 ${
                  paused ? "w-full" : "showcase-progress w-0"
                }`}
              />
            </div>

            {MODULES.map((item, index) => (
              <div
                key={item.id}
                role="tabpanel"
                id={`painel-${item.id}`}
                aria-labelledby={`aba-${item.id}`}
                hidden={index !== current}
                tabIndex={0}
                className={
                  index === current
                    ? `land-rise p-4 sm:p-6 lg:min-h-[32rem] ${FOCUS}`
                    : "hidden"
                }
              >
                <div className="mb-4 text-[11px] text-legis-muted">
                  Painel <span aria-hidden="true">/</span> {item.title}{" "}
                  <span className="ml-1 rounded-full bg-legis-gold/15 px-2 py-0.5 text-legis-gold-dark">
                    exemplo
                  </span>
                </div>
                <ModuleScreen id={item.id} />
                {index !== current ? (
                  <span className="sr-only">
                    {item.title}: {item.text}
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Legenda do módulo aberto */}
      <div className="mt-8 grid gap-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
        <div>
          <span className="block text-sm font-semibold text-legis-gold-dark">
            {String(current + 1).padStart(2, "0")} /{" "}
            {String(MODULES.length).padStart(2, "0")}
          </span>
          <h3 className="mb-0 mt-2 text-2xl font-semibold text-legis-ink">
            {active.title}
          </h3>
          <span className="mt-2 block max-w-2xl text-lg leading-relaxed text-legis-muted">
            {active.text}
          </span>
          <ul className="mt-4 flex flex-wrap gap-2">
            {active.points.map((point) => (
              <li
                key={point}
                className="rounded-full border border-neutral-light bg-legis-canvas px-3 py-1 text-sm text-legis-navy"
              >
                {point}
              </li>
            ))}
          </ul>
        </div>
        <a
          href="#planos"
          className={`inline-flex min-h-12 items-center justify-center rounded-xl bg-legis-navy px-5 py-3 text-base text-neutral-white transition hover:bg-legis-navy-hover ${FOCUS}`}
        >
          Ver este módulo nos planos
        </a>
      </div>
    </div>
  );
}
