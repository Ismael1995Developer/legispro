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
            <ul className="mt-8 grid gap-3 sm:grid-cols-2">
              {item.points.map((point) => (
                <li
                  key={point}
                  className="rounded-2xl bg-neutral-white px-4 py-3 text-base text-legis-navy"
                >
                  {point}
                </li>
              ))}
            </ul>
            <div
              className="mt-8 overflow-hidden rounded-2xl border border-neutral-light bg-neutral-white"
              aria-hidden="true"
            >
              <div className="flex gap-2 border-b border-neutral-light px-4 py-3">
                <span className="h-2.5 w-2.5 rounded-full bg-legis-gold" />
                <span className="h-2.5 w-2.5 rounded-full bg-neutral-light" />
                <span className="h-2.5 w-2.5 rounded-full bg-neutral-light" />
              </div>
              <ul className="space-y-3 p-5">
                {item.mock.map((line, lineIndex) => (
                  <li
                    key={line}
                    className="land-rise rounded-xl bg-legis-canvas px-4 py-3 text-base text-legis-ink"
                    style={{ animationDelay: `${lineIndex * 70}ms` }}
                  >
                    {line}
                  </li>
                ))}
              </ul>
            </div>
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
