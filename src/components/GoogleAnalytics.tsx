"use client";

import { useEffect, useCallback } from "react";
import { useCookieConsent } from "@/hooks/useCookieConsent";

interface GoogleAnalyticsProps {
  gaId: string;
}

export default function GoogleAnalytics({ gaId }: GoogleAnalyticsProps) {
  const { preferences, hasConsent, isLoading } = useCookieConsent();

  const loadGoogleAnalytics = useCallback(
    (gaId: string) => {
      // Verificar se já foi carregado
      if (typeof window.gtag === "function") return;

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

        // Configurar antes de carregar o script externo
        gtag("js", new Date());
        gtag("config", gaId, {
          anonymize_ip: true,
          cookie_flags: "SameSite=None;Secure",
          // Configurações de privacidade
          allow_google_signals: false,
          allow_ad_personalization_signals: false,
          // Desabilitar automatic tracking para reduzir reflows
          send_page_view: false, // Vamos enviar manualmente depois
        });

        // Carregar script do Google Analytics de forma não bloqueante
        const script = document.createElement("script");
        script.async = true;
        script.defer = true; // Adicionar defer para não bloquear
        script.src = `https://www.googletagmanager.com/gtag/js?id=${gaId}`;

        script.onload = () => {
          // Evento de consentimento
          gtag("consent", "update", {
            analytics_storage: preferences.analytics ? "granted" : "denied",
            ad_storage: preferences.marketing ? "granted" : "denied",
            functionality_storage: preferences.functional
              ? "granted"
              : "denied",
          });

          // Enviar pageview manualmente após tudo estar pronto
          // Usar requestIdleCallback para evitar reflow
          if (window.requestIdleCallback) {
            window.requestIdleCallback(() => {
              gtag("event", "page_view");
            });
          } else {
            // Fallback para navegadores sem requestIdleCallback
            setTimeout(() => {
              gtag("event", "page_view");
            }, 0);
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

  useEffect(() => {
    if (isLoading || !hasConsent) return;

    if (preferences.analytics && gaId) {
      loadGoogleAnalytics(gaId);
    }
  }, [preferences.analytics, hasConsent, isLoading, gaId, loadGoogleAnalytics]);

  // Não renderiza nada, apenas carrega scripts
  return null;
}
