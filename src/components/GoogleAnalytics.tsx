"use client";

import { useEffect, useCallback, useRef } from "react";
import { useCookieConsent } from "@/hooks/useCookieConsent";
import { usePathname } from "next/navigation";

interface GoogleAnalyticsProps {
  gaId: string;
}

/**
 * Componente Google Analytics otimizado para performance e privacidade
 * - Respeita LGPD/GDPR através de consentimento de cookies
 * - Carregamento assíncrono não bloqueante
 * - Configurações avançadas de privacidade
 * - Tracking de navegação SPA (Single Page Application)
 */
export default function GoogleAnalytics({ gaId }: GoogleAnalyticsProps) {
  const { preferences, hasConsent, isLoading } = useCookieConsent();
  const pathname = usePathname();
  const isLoadedRef = useRef(false);
  const previousPathRef = useRef<string>("");

  const loadGoogleAnalytics = useCallback(
    (gaId: string) => {
      // Verificar se já foi carregado
      if (isLoadedRef.current || typeof window.gtag === "function") {
        return;
      }

      // Usar requestIdleCallback para carregar após o conteúdo crítico
      // Isso evita reflows forçados durante o carregamento inicial
      const loadGA = () => {
        // Inicializar dataLayer antes de carregar o script
        // Isso evita reflows causados por queries de propriedades geométricas
        window.dataLayer = window.dataLayer || [];
        function gtag(...args: unknown[]) {
          window.dataLayer.push(args);
        }
        window.gtag = gtag;

        // Configurar consentimento padrão como "denied" (LGPD/GDPR)
        // Isso garante que nenhum dado seja coletado até o consentimento explícito
        gtag("consent", "default", {
          analytics_storage: "denied",
          ad_storage: "denied",
          functionality_storage: "denied",
          personalization_storage: "denied",
          security_storage: "granted", // Necessário para segurança
          wait_for_update: 500, // Aguardar atualização de consentimento
        });

        // Configurar antes de carregar o script externo
        gtag("js", new Date());
        gtag("config", gaId, {
          // Privacidade e LGPD/GDPR
          anonymize_ip: true, // Anonimizar IPs (LGPD/GDPR)
          cookie_flags: "SameSite=None;Secure;Max-Age=63072000", // Cookies seguros
          cookie_expires: 63072000, // 2 anos (padrão LGPD)

          // Desabilitar sinais do Google para privacidade
          allow_google_signals: false, // Não compartilhar dados com Google
          allow_ad_personalization_signals: false, // Não personalizar anúncios

          // Performance
          send_page_view: false, // Enviar manualmente para melhor controle
          transport_type: "beacon", // Usar beacon para melhor performance

          // Configurações de privacidade avançadas
          respect_dnt: true, // Respeitar Do Not Track
          use_amp_client_id: false, // Não usar AMP client ID
        });

        // Carregar script do Google Analytics de forma não bloqueante
        const script = document.createElement("script");
        script.async = true;
        script.defer = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${gaId}`;
        script.crossOrigin = "anonymous"; // Segurança CORS

        // Adicionar atributos de performance
        script.setAttribute("fetchpriority", "low");
        script.setAttribute("loading", "lazy");

        script.onload = () => {
          isLoadedRef.current = true;

          // Atualizar consentimento baseado nas preferências do usuário
          gtag("consent", "update", {
            analytics_storage: preferences.analytics ? "granted" : "denied",
            ad_storage: preferences.marketing ? "granted" : "denied",
            functionality_storage: preferences.functional
              ? "granted"
              : "denied",
            personalization_storage: preferences.marketing
              ? "granted"
              : "denied",
          });

          // Enviar pageview inicial apenas se consentimento foi dado
          if (preferences.analytics) {
            // Usar requestIdleCallback para evitar reflow
            if (window.requestIdleCallback) {
              window.requestIdleCallback(
                () => {
                  gtag("event", "page_view", {
                    page_path: window.location.pathname,
                    page_title: document.title,
                  });
                },
                { timeout: 2000 },
              );
            } else {
              // Fallback para navegadores sem requestIdleCallback
              setTimeout(() => {
                gtag("event", "page_view", {
                  page_path: window.location.pathname,
                  page_title: document.title,
                });
              }, 0);
            }
          }
        };

        script.onerror = () => {
          // Log de erro em desenvolvimento (não em produção)
          if (process.env.NODE_ENV === "development") {
            console.warn("Erro ao carregar Google Analytics");
          }
        };

        document.head.appendChild(script);
      };

      // Carregar após o conteúdo crítico estar renderizado
      if (window.requestIdleCallback) {
        window.requestIdleCallback(loadGA, { timeout: 2000 });
      } else {
        // Fallback: carregar após um pequeno delay
        setTimeout(loadGA, 100);
      }
    },
    [preferences],
  );

  // Carregar Google Analytics quando houver consentimento
  useEffect(() => {
    if (isLoading || !hasConsent || !gaId) return;

    if (preferences.analytics) {
      loadGoogleAnalytics(gaId);
    }
  }, [preferences.analytics, hasConsent, isLoading, gaId, loadGoogleAnalytics]);

  // Atualizar consentimento quando as preferências mudarem
  useEffect(() => {
    if (!isLoadedRef.current || typeof window.gtag !== "function") return;

    window.gtag("consent", "update", {
      analytics_storage: preferences.analytics ? "granted" : "denied",
      ad_storage: preferences.marketing ? "granted" : "denied",
      functionality_storage: preferences.functional ? "granted" : "denied",
      personalization_storage: preferences.marketing ? "granted" : "denied",
    });
  }, [preferences]);

  // Tracking de navegação SPA (Single Page Application)
  // Rastrear mudanças de rota no Next.js
  useEffect(() => {
    if (
      !isLoadedRef.current ||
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
  }, [pathname, preferences.analytics]);

  // Não renderiza nada, apenas carrega scripts
  return null;
}
