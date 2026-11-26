"use client";

import { useEffect, useState } from "react";
import {
  LandingAddons,
  LandingBeforeAfter,
  LandingBento,
  LandingFinalCta,
  LandingSecurity,
  LandingShowcase,
  LandingSteps,
  LandingWaitlist,
} from "./LandingSections";
import { LandingPlans } from "./LandingPlans";
import type { OfferResult } from "@/lib/landing/offer";
import type { PublicWaitlist } from "@/lib/landing/waitlist";

type OfferBody = { result?: OfferResult; base?: unknown };
type WaitBody = { list?: PublicWaitlist | null };

function isOfferResult(value: OfferResult | undefined): value is OfferResult {
  return value?.status === "ok" || value?.status === "unavailable";
}

/**
 * Tudo abaixo da dobra. O HTML em cache da home não traz planos, add-ons
 * nem o texto da lista: isso chega depois, igual para quem já aceitou o
 * pixel e para quem ainda não decidiu.
 */
export function LandingDeferred() {
  const [offer, setOffer] = useState<OfferResult | null>(null);
  const [base, setBase] = useState<string | null>(null);
  const [list, setList] = useState<PublicWaitlist | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancel = false;
    void Promise.all([
      fetch("/api/landing/oferta").then((response) => response.json()),
      fetch("/api/landing/lista-espera").then((response) => response.json()),
    ])
      .then(([offerBody, waitBody]: [OfferBody, WaitBody]) => {
        if (cancel) return;
        setOffer(
          isOfferResult(offerBody.result)
            ? offerBody.result
            : { status: "unavailable", reason: "error" },
        );
        setBase(typeof offerBody.base === "string" ? offerBody.base : null);
        setList(waitBody.list ?? null);
        setReady(true);
      })
      .catch(() => {
        if (cancel) return;
        setOffer({ status: "unavailable", reason: "error" });
        setReady(true);
      });
    return () => {
      cancel = true;
    };
  }, []);

  return (
    <>
      <LandingShowcase />
      <LandingBento />
      <LandingBeforeAfter />
      <LandingSteps />
      {ready && offer ? (
        <>
          <LandingPlans result={offer} base={base} />
          <LandingAddons offer={offer.status === "ok" ? offer.offer : null} />
          <LandingWaitlist list={list} />
        </>
      ) : (
        <div className="min-h-40" aria-busy="true" />
      )}
      <LandingSecurity />
      <LandingFinalCta />
    </>
  );
}
