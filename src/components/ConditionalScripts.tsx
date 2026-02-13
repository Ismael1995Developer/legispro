"use client";

import { useEffect } from "react";
import { useCookieConsent } from "@/hooks/useCookieConsent";
import { useCallback } from "react";

export default function ConditionalScripts() {
  const { preferences, hasConsent, isLoading } = useCookieConsent();

  const loadAnalyticsScripts = useCallback(() => {
    // Google Analytics já é carregado pelo componente GoogleAnalytics
    if (process.env.NODE_ENV === "development") {
      console.log("Analytics scripts loaded");
    }
  }, []);

  const loadMarketingScripts = useCallback(() => {
    // Facebook Pixel
    if (process.env.NEXT_PUBLIC_FB_PIXEL_ID) {
      loadFacebookPixel(process.env.NEXT_PUBLIC_FB_PIXEL_ID);
    }

    // Google Ads
    if (process.env.NEXT_PUBLIC_GA_ADS_ID) {
      loadGoogleAds(process.env.NEXT_PUBLIC_GA_ADS_ID);
    }

    if (process.env.NODE_ENV === "development") {
      console.log("Marketing scripts loaded");
    }
  }, []);

  const loadFunctionalScripts = useCallback(() => {
    // Scripts funcionais como chat, mapas, etc.
    if (process.env.NODE_ENV === "development") {
      console.log("Functional scripts loaded");
    }
  }, []);

  useEffect(() => {
    if (isLoading || !hasConsent) return;

    // Carregar scripts baseado no consentimento
    if (preferences.analytics) {
      loadAnalyticsScripts();
    }
    if (preferences.marketing) {
      loadMarketingScripts();
    }
    if (preferences.functional) {
      loadFunctionalScripts();
    }
  }, [
    preferences,
    hasConsent,
    isLoading,
    loadAnalyticsScripts,
    loadMarketingScripts,
    loadFunctionalScripts,
  ]);

  const loadFacebookPixel = (pixelId: string) => {
    if (typeof window.fbq === "function") return; // Já carregado

    // Carregar script do Facebook Pixel
    const script = document.createElement("script");
    script.innerHTML = `
      !function(f,b,e,v,n,t,s)
      {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
      n.callMethod.apply(n,arguments):n.queue.push(arguments)};
      if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
      n.queue=[];t=b.createElement(e);t.async=!0;
      t.src=v;s=b.getElementsByTagName(e)[0];
      s.parentNode.insertBefore(t,s)}(window, document,'script',
      'https://connect.facebook.net/en_US/fbevents.js');
      fbq('init', '${pixelId}');
      fbq('track', 'PageView');
    `;
    document.head.appendChild(script);

    // Adicionar noscript para fallback
    const noscript = document.createElement("noscript");
    noscript.innerHTML = `<img height="1" width="1" style="display:none" src="https://www.facebook.com/tr?id=${pixelId}&ev=PageView&noscript=1" />`;
    document.head.appendChild(noscript);
  };

  const loadGoogleAds = (adsId: string) => {
    if (typeof window.gtag === "function") return; // Já carregado pelo Google Analytics

    // Configurar Google Ads
    window.dataLayer = window.dataLayer || [];
    function gtag(...args: unknown[]) {
      window.dataLayer.push(args);
    }
    window.gtag = gtag;

    gtag("js", new Date());
    gtag("config", adsId, {
      anonymize_ip: true,
    });
  };

  return null;
}
