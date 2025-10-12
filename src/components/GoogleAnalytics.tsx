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

      // Carregar script do Google Analytics
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${gaId}`;
      script.onload = () => {
        // Configurar gtag
        window.dataLayer = window.dataLayer || [];
        function gtag(...args: unknown[]) {
          window.dataLayer.push(args);
        }
        window.gtag = gtag;

        gtag("js", new Date());
        gtag("config", gaId, {
          anonymize_ip: true,
          cookie_flags: "SameSite=None;Secure",
          // Configurações de privacidade
          allow_google_signals: false,
          allow_ad_personalization_signals: false,
        });

        // Evento de consentimento
        gtag("consent", "update", {
          analytics_storage: preferences.analytics ? "granted" : "denied",
          ad_storage: preferences.marketing ? "granted" : "denied",
          functionality_storage: preferences.functional ? "granted" : "denied",
        });
      };

      document.head.appendChild(script);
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
