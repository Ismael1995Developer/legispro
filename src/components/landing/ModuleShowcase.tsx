"use client";

import { useEffect, useState } from "react";
import { MODULES } from "./content";
import { trackLandingInteraction } from "@/lib/landing/landing-events";

/**
 * Um módulo por vez. O texto de todos permanece no HTML, escondido,
 * para a troca não apagar o conteúdo da página.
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

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[280px_minmax(0,1fr)]">
      <div
        role="tablist"
        aria-label="Módulos do LegisPro"
        className="flex gap-2 overflow-x-auto lg:flex-col lg:overflow-visible"
      >
        {MODULES.map((item, index) => {
          const selected = index === current;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`aba-${item.id}`}
              aria-selected={selected}
              aria-controls={`painel-${item.id}`}
              className={`shrink-0 rounded-2xl px-4 py-3 text-left text-base transition-colors duration-200 motion-reduce:transition-none lg:w-full ${
                selected
                  ? "bg-legis-navy text-neutral-white"
                  : "bg-legis-canvas text-legis-navy hover:bg-neutral-light"
              }`}
              onClick={() => {
                setPaused(true);
                setCurrent(index);
                trackLandingInteraction("landing_module");
              }}
            >
              {item.title}
            </button>
          );
        })}
      </div>

      <div className="min-w-0">
        <div
          className="mb-4 h-1 overflow-hidden rounded-full bg-neutral-light"
          aria-hidden="true"
        >
          <div
            key={`${current}-${paused ? "pausa" : "anda"}`}
            className={`h-full bg-legis-gold ${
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
            className={
              index === current
                ? "land-rise min-h-[28rem] rounded-[2rem] border border-neutral-light bg-legis-canvas p-8 sm:p-10"
                : "hidden"
            }
          >
            <p className="text-sm text-legis-gold-dark">
              {String(index + 1).padStart(2, "0")} /{" "}
              {String(MODULES.length).padStart(2, "0")}
            </p>
            <h3 className="mt-3 text-3xl font-semibold text-legis-ink">
              {item.title}
            </h3>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-legis-muted">
              {item.text}
            </p>
            <ModuleScreen item={item} />
            <a
              href="#planos"
              className="mt-8 inline-flex min-h-12 items-center rounded-2xl bg-legis-navy px-5 py-3 text-base text-neutral-white"
            >
              Ver este módulo nos planos
            </a>
            <p className="sr-only">{active.title}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

type ModuleItem = (typeof MODULES)[number];

/** Recorte estático do painel: faixa azul, cartões e a lista do módulo. */
function ModuleScreen({ item }: { item: ModuleItem }) {
  if (item.id === "acoes") {
    return (
      <div className="mt-8 overflow-hidden rounded-2xl border border-neutral-light bg-neutral-white shadow-sm">
        <ScreenBar title="Quadro" subtitle={item.title} />
        <div className="grid grid-cols-3 gap-2 bg-legis-canvas p-3">
          {item.mock.map((column) => (
            <div key={column}>
              <p className="px-1 text-xs font-semibold text-legis-muted">
                {column}
              </p>
              <div className="mt-2 rounded-xl border border-neutral-light bg-neutral-white p-3 text-sm text-legis-ink">
                {item.points[0]}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mt-8 overflow-hidden rounded-2xl border border-neutral-light bg-legis-canvas shadow-sm">
      <ScreenBar title="Bom dia" subtitle={item.title} />
      <div className="grid gap-3 p-4 sm:grid-cols-2">
        {item.points.map((point, index) => (
          <div
            key={point}
            className="rounded-xl border border-neutral-light bg-neutral-white p-3"
          >
            <span className="mb-2 inline-flex rounded-lg bg-legis-navy p-1.5">
              <span className="block h-3 w-3 rounded-sm bg-neutral-white/80" />
            </span>
            <p className="text-base font-bold text-legis-ink">
              {item.mock[index] ?? "—"}
            </p>
            <p className="text-xs text-legis-muted">{point}</p>
          </div>
        ))}
      </div>
      <div className="px-4 pb-4">
        <div className="overflow-hidden rounded-xl border border-neutral-light bg-neutral-white">
          <div className="grid grid-cols-[1fr_auto] border-b border-neutral-light px-3 py-2 text-xs font-medium text-legis-muted">
            <span>Registro</span>
            <span>Situação</span>
          </div>
          {item.mock.map((line) => (
            <div
              key={line}
              className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-neutral-light px-3 py-2.5 last:border-0"
            >
              <span className="text-sm text-legis-ink">{line}</span>
              <span className="rounded-full bg-neutral-light px-2 py-0.5 text-xs text-legis-navy">
                No prazo
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ScreenBar({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="flex items-center justify-between gap-3 bg-legis-navy px-4 py-4 text-neutral-white">
      <div>
        <p className="text-lg font-bold tracking-tight">{title}</p>
        <p className="text-xs text-legis-mist">{subtitle} · dados de exemplo</p>
      </div>
      <span className="rounded-lg bg-neutral-white px-3 py-1.5 text-xs font-medium text-legis-navy">
        Atualizar
      </span>
    </div>
  );
}
