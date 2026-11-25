"use client";

import { useState } from "react";
import { MODULES } from "./content";
import { trackLandingInteraction } from "@/lib/landing/landing-events";

/** Abas da demonstração. O texto de cada módulo permanece no HTML. */
export default function ModuleShowcase() {
  const [current, setCurrent] = useState(0);
  const active = MODULES[current];

  return (
    <div>
      <div
        role="tablist"
        aria-label="Módulos do LegisPro"
        className="flex gap-2 overflow-x-auto pb-2"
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
              className={`shrink-0 rounded-full border px-3 py-2 text-sm ${
                selected
                  ? "border-legis-navy bg-legis-navy text-neutral-white"
                  : "border-neutral-light bg-neutral-white text-legis-navy"
              }`}
              onClick={() => {
                setCurrent(index);
                trackLandingInteraction("landing_module");
              }}
            >
              {item.title}
            </button>
          );
        })}
      </div>
      {MODULES.map((item, index) => (
        <div
          key={item.id}
          role="tabpanel"
          id={`painel-${item.id}`}
          aria-labelledby={`aba-${item.id}`}
          hidden={index !== current}
          className="mt-6 grid items-start gap-6 lg:grid-cols-[1.1fr_0.9fr]"
        >
          <div>
            <h3 className="text-2xl font-semibold text-legis-ink">
              {item.title}
            </h3>
            <p className="mt-3 text-base leading-relaxed text-legis-muted">
              {item.text}
            </p>
            <ul className="mt-4 space-y-2">
              {item.points.map((point) => (
                <li key={point} className="text-base text-legis-navy">
                  {point}
                </li>
              ))}
            </ul>
            <a
              href="#planos"
              className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-legis-gold px-4 py-2 text-sm text-legis-navy-dark"
            >
              Conhecer os planos
            </a>
          </div>
          <ul
            className="space-y-2 rounded-2xl border border-neutral-light bg-legis-canvas p-4"
            aria-hidden="true"
          >
            {item.mock.map((line) => (
              <li
                key={line}
                className="rounded-xl bg-neutral-white px-3 py-2 text-sm text-legis-ink"
              >
                {line}
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="sr-only">{active.title}</p>
    </div>
  );
}
