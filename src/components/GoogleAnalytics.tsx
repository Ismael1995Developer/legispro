"use client";

import { useEffect, useRef } from "react";
import { useCookieConsent } from "@/hooks/useCookieConsent";
import { usePathname } from "next/navigation";
import { env } from "@/config/env";

/**
 * Componente Google Analytics - Gerencia consentimento e tracking
 * Carrega o script do Google Analytics apenas após consentimento para melhor performance
 */
export default function GoogleAnalytics() {
  const { preferences, hasConsent, isLoading } = useCookieConsent();
  const pathname = usePathname();
  const previousPathRef = useRef<string>("");
  const initialPageViewSent = useRef(false);
  const scriptLoadedRef = useRef(false);

  // Carregar script do Google Analytics apenas após consentimento
  useEffect(() => {
    if (
      isLoading ||
      !hasConsent ||
      !preferences?.analytics ||
      scriptLoadedRef.current ||
      typeof window === "undefined"
    )
      return;

    // Verificar se o script já foi carregado
    if (document.querySelector(`script[src*="googletagmanager.com/gtag/js"]`)) {
      scriptLoadedRef.current = true;
      return;
    }

    // Carregar script dinamicamente após consentimento
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${env.GA_ID}`;
    script.onload = () => {
      if (typeof window.gtag === "function") {
        window.gtag("js", new Date());
        window.gtag("config", env.GA_ID);
        scriptLoadedRef.current = true;
      }
    };
    document.head.appendChild(script);

    // Cleanup
    return () => {
      // Não remover o script após carregado para evitar recarregamento
    };
  }, [hasConsent, preferences?.analytics, isLoading]);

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
