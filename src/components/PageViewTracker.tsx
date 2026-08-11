"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useUserBehavior } from "@/hooks/useUserBehavior";
import { services } from "@/data/services";
import { captureAttributionTouch } from "@/lib/behavior-tracker/storage-manager";

const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "gclid",
  "fbclid",
] as const;

export default function PageViewTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { trackPageVisit } = useUserBehavior();

  useEffect(() => {
    if (!pathname || !trackPageVisit) return;

    // Extrair serviceId da URL
    const serviceId = services.find((service) =>
      pathname.startsWith(service.href),
    )?.id;

    // Rastrear visita
    trackPageVisit(pathname, serviceId);
  }, [pathname, trackPageVisit]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const utm: Record<string, string> = {};
    for (const key of UTM_KEYS) {
      const value = searchParams?.get(key);
      if (value) utm[key] = value;
    }

    // document.referrer só é útil como sinal de aquisição quando é EXTERNO
    // (outra origem) — não muda em navegação interna via next/link, então
    // não corre o risco de "reabrir" o toque a cada clique no próprio site.
    let externalReferrer: string | undefined;
    if (document.referrer) {
      try {
        if (new URL(document.referrer).origin !== window.location.origin) {
          externalReferrer = document.referrer;
        }
      } catch {
        // referrer malformado — ignora
      }
    }

    captureAttributionTouch({
      utm: Object.keys(utm).length ? utm : undefined,
      referrer: externalReferrer,
      landingPage: pathname,
    });
  }, [pathname, searchParams]);

  return null;
}
