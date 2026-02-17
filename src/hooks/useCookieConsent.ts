"use client";

import { useState, useEffect } from "react";
import { behaviorDebug } from "@/lib/behavior-tracker/debug";

export interface CookiePreferences {
  necessary: boolean;
  analytics: boolean;
  marketing: boolean;
  functional: boolean;
}

export function useCookieConsent() {
  const [preferences, setPreferences] = useState<CookiePreferences>({
    necessary: true,
    analytics: false,
    marketing: false,
    functional: false,
  });
  const [hasConsent, setHasConsent] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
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
        behaviorDebug("consent:loaded", {
          hasConsent: true,
          analytics: Boolean(savedPreferences.analytics),
          marketing: Boolean(savedPreferences.marketing),
          functional: Boolean(savedPreferences.functional),
        });
      }
    } catch (error) {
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
