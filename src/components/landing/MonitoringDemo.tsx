"use client";

import { useEffect, useState } from "react";
import { DEMO_STEPS, MONITORING } from "./content";
import { trackLandingInteraction } from "@/lib/landing/landing-events";
import { EXAMPLE_ANCHOR } from "@/lib/landing/offer";

/**
 * Demonstração ilustrativa. Não consulta monitoramento nem publicação real.
 * Os títulos ficam no HTML mesmo com o movimento desligado.
 */
export default function MonitoringDemo() {
  const [step, setStep] = useState(0);
  const [run, setRun] = useState(0);

  useEffect(() => {
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduce) return;
    trackLandingInteraction("landing_demo_start");
    const timer = window.setInterval(() => {
      setStep((current) => {
        if (current >= DEMO_STEPS.length - 1) {
          window.clearInterval(timer);
          trackLandingInteraction("landing_demo_complete");
          return current;
        }
        return current + 1;
      });
    }, 1600);
    return () => window.clearInterval(timer);
  }, [run]);

  return (
    <div
      id={EXAMPLE_ANCHOR}
      className="scroll-mt-4 rounded-2xl border border-legis-mist/30 bg-neutral-cream p-4 text-legis-ink sm:p-5"
    >
      <ol className="space-y-2" aria-label="Etapas da demonstração">
        {DEMO_STEPS.map((item, index) => {
          const on = index <= step;
          return (
            <li
              key={item.title}
              aria-current={index === step ? "step" : undefined}
              className={`land-rise rounded-xl border px-3 py-2.5 ${
                on
                  ? "border-legis-blue/30 bg-neutral-white"
                  : "border-transparent bg-neutral-white/60"
              }`}
            >
              <p className="text-sm font-semibold">
                <span className="mr-2 text-legis-blue">
                  {String(index + 1).padStart(2, "0")}
                </span>
                {item.title}
              </p>
              <p className="mt-1 text-sm text-legis-muted">{item.text}</p>
              {index === step ? (
                <p className="mt-1 text-xs text-legis-navy">{item.sample}</p>
              ) : null}
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        onClick={() => {
          setStep(0);
          setRun((value) => value + 1);
        }}
        className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-legis-navy px-4 py-2 text-sm text-neutral-white"
      >
        {MONITORING.repeat}
      </button>
    </div>
  );
}
