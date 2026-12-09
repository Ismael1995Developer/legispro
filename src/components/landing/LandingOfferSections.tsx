"use client";

import { useEffect, useState } from "react";
import { LandingPlans } from "./LandingPlans";
import {
  LandingAddons,
  LandingServices,
  LandingWaitlist,
} from "./LandingSections";
import type { OfferResult } from "@/lib/landing/offer";
import { fetchOfferOnce } from "@/lib/landing/offer-client";
import type { PublicWaitlist } from "@/lib/landing/waitlist";

/**
 * Planos, extras e serviços já chegam no HTML (o servidor leu a oferta), para
 * busca e para quem não roda JavaScript. O HTML pode passar pela Cloudflare
 * por até 15 min; por isso o navegador confere a oferta atual e troca o que
 * mudou. Resposta ruim não apaga uma oferta boa.
 */
export function LandingOfferSections({
  initial,
  base,
}: {
  initial: OfferResult;
  base: string | null;
}) {
  const [result, setResult] = useState<OfferResult>(initial);
  const [linkBase, setLinkBase] = useState<string | null>(base);

  useEffect(() => {
    let cancel = false;
    void fetchOfferOnce().then((body) => {
      if (cancel || body.result?.status !== "ok") return;
      setResult(body.result);
      if (typeof body.base === "string") setLinkBase(body.base);
    });
    return () => {
      cancel = true;
    };
  }, []);

  const offer = result.status === "ok" ? result.offer : null;
  return (
    <>
      <LandingPlans result={result} base={linkBase} />
      <LandingAddons offer={offer} />
      <LandingServices offer={offer} />
    </>
  );
}

/** Lista de espera: só ocupa a página quando está aberta. */
export function LandingWaitlistSlot() {
  const [list, setList] = useState<PublicWaitlist | null>(null);

  useEffect(() => {
    let cancel = false;
    fetch("/api/landing/lista-espera")
      .then((response) => response.json())
      .then((body: { list?: PublicWaitlist | null }) => {
        if (!cancel) setList(body.list ?? null);
      })
      .catch(() => {});
    return () => {
      cancel = true;
    };
  }, []);

  return list?.open ? <LandingWaitlist list={list} /> : null;
}
