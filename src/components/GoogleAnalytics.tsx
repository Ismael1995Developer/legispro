"use client";

import { useEffect, useRef } from "react";
import { useCookieConsent } from "@/hooks/useCookieConsent";
import { usePathname } from "next/navigation";

interface GoogleAnalyticsProps {
  gaId: string;
}

/**
 * Componente Google Analytics - Gerencia consentimento e tracking
 * A tag base já está no <head> para detecção do Google
 * Este componente apenas gerencia o consentimento e tracking de navegação
 */
export default function GoogleAnalytics({ gaId }: GoogleAnalyticsProps) {
  const { preferences, hasConsent, isLoading } = useCookieConsent();
  const pathname = usePathname();
  const previousPathRef = useRef<string>("");
  const initialPageViewSent = useRef(false);

  // Atualizar consentimento e enviar pageview inicial quando houver consentimento
  useEffect(() => {
    if (isLoading || !hasConsent || typeof window.gtag !== "function") return;

    // Atualizar consentimento baseado nas preferências
    window.gtag("consent", "update", {
      analytics_storage: preferences.analytics ? "granted" : "denied",
      ad_storage: preferences.marketing ? "granted" : "denied",
      functionality_storage: preferences.functional ? "granted" : "denied",
      personalization_storage: preferences.marketing ? "granted" : "denied",
    });

    // Enviar pageview inicial apenas uma vez se consentimento foi dado
    if (preferences.analytics && !initialPageViewSent.current && pathname) {
      initialPageViewSent.current = true;

      if (window.requestIdleCallback) {
        window.requestIdleCallback(
          () => {
            if (typeof window.gtag === "function") {
              window.gtag("event", "page_view", {
                page_path: pathname,
                page_title: document.title,
              });
            }
          },
          { timeout: 2000 },
        );
      } else {
        setTimeout(() => {
          if (typeof window.gtag === "function") {
            window.gtag("event", "page_view", {
              page_path: pathname,
              page_title: document.title,
            });
          }
        }, 0);
      }
    }
  }, [preferences, hasConsent, isLoading, pathname]);

  // Tracking de navegação SPA (Single Page Application)
  // Rastrear mudanças de rota no Next.js
  useEffect(() => {
    if (
      !hasConsent ||
      isLoading ||
      typeof window.gtag !== "function" ||
      !preferences.analytics ||
      pathname === previousPathRef.current
    ) {
      previousPathRef.current = pathname;
      return;
    }

    // Atualizar página quando a rota mudar
    if (window.requestIdleCallback) {
      window.requestIdleCallback(
        () => {
          if (typeof window.gtag === "function") {
            window.gtag("event", "page_view", {
              page_path: pathname,
              page_title: document.title,
            });
          }
        },
        { timeout: 1000 },
      );
    } else {
      setTimeout(() => {
        if (typeof window.gtag === "function") {
          window.gtag("event", "page_view", {
            page_path: pathname,
            page_title: document.title,
          });
        }
      }, 0);
    }

    previousPathRef.current = pathname;
  }, [pathname, preferences.analytics, hasConsent, isLoading]);

  return null;
}
