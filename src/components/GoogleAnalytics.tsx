"use client";

import { useEffect, useRef } from "react";
import { useCookieConsent } from "@/hooks/useCookieConsent";
import { usePathname } from "next/navigation";

/**
 * Componente Google Analytics - Gerencia consentimento e tracking
 * A tag base já está no <head> para detecção do Google
 * Este componente apenas gerencia o consentimento e tracking de navegação
 */
export default function GoogleAnalytics() {
  // #region agent log
  if (typeof window !== "undefined") {
    fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: "GoogleAnalytics.tsx:start",
        message: "Component started",
        data: { windowDefined: typeof window !== "undefined" },
        timestamp: Date.now(),
        runId: "run1",
        hypothesisId: "A",
      }),
    }).catch(() => {});
  }
  // #endregion

  // #region agent log
  let cookieConsentHook;
  try {
    cookieConsentHook = useCookieConsent();
    if (typeof window !== "undefined") {
      fetch(
        "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "GoogleAnalytics.tsx:afterCookieConsent",
            message: "useCookieConsent called",
            data: {
              hasCookieConsentHook: !!cookieConsentHook,
              hasPreferences: !!cookieConsentHook?.preferences,
              hasHasConsent: cookieConsentHook?.hasConsent !== undefined,
              hasIsLoading: cookieConsentHook?.isLoading !== undefined,
            },
            timestamp: Date.now(),
            runId: "run1",
            hypothesisId: "D",
          }),
        },
      ).catch(() => {});
    }
  } catch (error) {
    if (typeof window !== "undefined") {
      fetch(
        "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "GoogleAnalytics.tsx:useCookieConsentError",
            message: "Error calling useCookieConsent",
            data: {
              error: String(error),
              errorStack: error instanceof Error ? error.stack : undefined,
            },
            timestamp: Date.now(),
            runId: "run1",
            hypothesisId: "D",
          }),
        },
      ).catch(() => {});
    }
    throw error;
  }
  // #endregion

  // #region agent log
  let pathnameHook;
  try {
    pathnameHook = usePathname();
    if (typeof window !== "undefined") {
      fetch(
        "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "GoogleAnalytics.tsx:afterPathname",
            message: "usePathname called",
            data: {
              hasPathnameHook: pathnameHook !== undefined,
              pathnameValue: pathnameHook,
              pathnameType: typeof pathnameHook,
            },
            timestamp: Date.now(),
            runId: "run1",
            hypothesisId: "E",
          }),
        },
      ).catch(() => {});
    }
  } catch (error) {
    if (typeof window !== "undefined") {
      fetch(
        "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "GoogleAnalytics.tsx:usePathnameError",
            message: "Error calling usePathname",
            data: {
              error: String(error),
              errorStack: error instanceof Error ? error.stack : undefined,
            },
            timestamp: Date.now(),
            runId: "run1",
            hypothesisId: "E",
          }),
        },
      ).catch(() => {});
    }
    throw error;
  }
  // #endregion

  const { preferences, hasConsent, isLoading } = cookieConsentHook;
  const pathname = pathnameHook;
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

  // Inicializar tracking de links de agendamento após o consentimento
  useEffect(() => {
    if (
      isLoading ||
      !hasConsent ||
      !preferences?.analytics ||
      typeof window === "undefined"
    )
      return;

    let initialTimeout: NodeJS.Timeout | null = null;
    let debounceTimeout: NodeJS.Timeout | null = null;
    let observer: MutationObserver | null = null;

    // Carregar e inicializar tracking de links de agendamento
    import("@/lib/trackDirectAppointmentLinks")
      .then((module) => {
        const { trackDirectAppointmentLinks } = module;

        // Função para rastrear links diretos
        const setupTracking = () => {
          try {
            trackDirectAppointmentLinks();
          } catch (error) {
            if (process.env.NODE_ENV === "development") {
              console.warn("Failed to track appointment links:", error);
            }
          }
        };

        // Função debounced para evitar muitas chamadas
        const debouncedSetupTracking = () => {
          if (debounceTimeout) {
            clearTimeout(debounceTimeout);
          }
          debounceTimeout = setTimeout(setupTracking, 300);
        };

        // Rastrear links diretos após um pequeno delay inicial
        initialTimeout = setTimeout(setupTracking, 1000);

        // Re-rastrear após mudanças no DOM (SPA navigation)
        if (document.body) {
          observer = new MutationObserver(() => {
            debouncedSetupTracking();
          });

          observer.observe(document.body, {
            childList: true,
            subtree: true,
          });
        }

        // Re-rastrear quando a rota mudar (Next.js SPA)
        setupTracking();
      })
      .catch((error) => {
        if (process.env.NODE_ENV === "development") {
          console.warn("Failed to load appointment tracking:", error);
        }
      });

    // Cleanup
    return () => {
      if (initialTimeout) {
        clearTimeout(initialTimeout);
      }
      if (debounceTimeout) {
        clearTimeout(debounceTimeout);
      }
      if (observer) {
        observer.disconnect();
      }
    };
  }, [preferences?.analytics, hasConsent, isLoading]);

  return null;
}
