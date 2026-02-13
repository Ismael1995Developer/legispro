"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useCookieConsent } from "@/hooks/useCookieConsent";

// Client Component wrapper para PageViewTracker
// Usa dynamic import com ssr: false
const PageViewTracker = dynamic(() => import("@/components/PageViewTracker"), {
  ssr: false, // Não renderizar no servidor
});

export default function PageViewTrackerClient() {
  const {
    hasConsent,
    preferences,
    isLoading: isConsentLoading,
  } = useCookieConsent();
  const [shouldTrack, setShouldTrack] = useState(false);

  // Só rastrear se tiver consentimento para analytics
  useEffect(() => {
    if (isConsentLoading) return;

    if (hasConsent && preferences?.analytics) {
      setShouldTrack(true);
    } else {
      setShouldTrack(false);
    }
  }, [hasConsent, preferences?.analytics, isConsentLoading]);

  // Não renderizar até que o consentimento seja verificado e aprovado
  if (!shouldTrack || isConsentLoading) {
    return null;
  }

  return <PageViewTracker />;
}
