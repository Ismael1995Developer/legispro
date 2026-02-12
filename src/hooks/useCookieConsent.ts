"use client";

import { useState, useEffect } from "react";

export interface CookiePreferences {
  necessary: boolean;
  analytics: boolean;
  marketing: boolean;
  functional: boolean;
}

export function useCookieConsent() {
  // #region agent log
  if (typeof window !== "undefined") {
    fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: "useCookieConsent.ts:start",
        message: "Hook started",
        data: { windowDefined: true },
        timestamp: Date.now(),
        runId: "run1",
        hypothesisId: "I",
      }),
    }).catch(() => {});
  }
  // #endregion

  const [preferences, setPreferences] = useState<CookiePreferences>({
    necessary: true,
    analytics: false,
    marketing: false,
    functional: false,
  });
  const [hasConsent, setHasConsent] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // #region agent log
    if (typeof window !== "undefined") {
      fetch(
        "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "useCookieConsent.ts:useEffect",
            message: "useEffect started",
            data: {
              windowDefined: true,
              localStorageAvailable: typeof localStorage !== "undefined",
            },
            timestamp: Date.now(),
            runId: "run1",
            hypothesisId: "J",
          }),
        },
      ).catch(() => {});
    }
    // #endregion

    // Verificar se estamos no cliente antes de acessar localStorage
    if (typeof window === "undefined" || typeof localStorage === "undefined") {
      setIsLoading(false);
      return;
    }

    try {
      // Verificar se há consentimento salvo
      const savedConsent = localStorage.getItem("cookie-consent");
      if (savedConsent) {
        const savedPreferences = JSON.parse(savedConsent);
        setPreferences(savedPreferences);
        setHasConsent(true);
        // #region agent log
        fetch(
          "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              location: "useCookieConsent.ts:loaded",
              message: "Consent loaded from localStorage",
              data: { hasConsent: true },
              timestamp: Date.now(),
              runId: "run1",
              hypothesisId: "K",
            }),
          },
        ).catch(() => {});
        // #endregion
      }
    } catch (error) {
      // #region agent log
      if (typeof window !== "undefined") {
        fetch(
          "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              location: "useCookieConsent.ts:error",
              message: "Error loading consent",
              data: { error: String(error) },
              timestamp: Date.now(),
              runId: "run1",
              hypothesisId: "L",
            }),
          },
        ).catch(() => {});
      }
      // #endregion
      console.error("Erro ao carregar consentimento:", error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const updatePreferences = (newPreferences: Partial<CookiePreferences>) => {
    if (typeof window === "undefined" || typeof localStorage === "undefined") {
      return;
    }

    const updatedPreferences = {
      ...preferences,
      ...newPreferences,
      necessary: true, // Sempre true
    };
    setPreferences(updatedPreferences);
    localStorage.setItem("cookie-consent", JSON.stringify(updatedPreferences));
    setHasConsent(true);
  };

  const acceptAll = () => {
    const allAccepted = {
      necessary: true,
      analytics: true,
      marketing: true,
      functional: true,
    };
    updatePreferences(allAccepted);
  };

  const rejectAll = () => {
    const onlyNecessary = {
      necessary: true,
      analytics: false,
      marketing: false,
      functional: false,
    };
    updatePreferences(onlyNecessary);
  };

  const resetConsent = () => {
    if (typeof window === "undefined" || typeof localStorage === "undefined") {
      return;
    }

    localStorage.removeItem("cookie-consent");
    setPreferences({
      necessary: true,
      analytics: false,
      marketing: false,
      functional: false,
    });
    setHasConsent(false);
  };

  return {
    preferences,
    hasConsent,
    isLoading,
    updatePreferences,
    acceptAll,
    rejectAll,
    resetConsent,
  };
}
