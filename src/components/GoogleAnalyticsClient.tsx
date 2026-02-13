"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";

// Wrapper client-safe para GoogleAnalytics
// Usa dynamic import com ssr: false para evitar problemas de SSR
const GoogleAnalytics = dynamic(() => import("./GoogleAnalytics"), {
  ssr: false,
});

export default function GoogleAnalyticsClient() {
  // #region agent log
  useEffect(() => {
    fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: "GoogleAnalyticsClient.tsx:mount",
        message: "GoogleAnalyticsClient mounted",
        data: { windowDefined: typeof window !== "undefined" },
        timestamp: Date.now(),
        runId: "run1",
        hypothesisId: "A",
      }),
    }).catch(() => {});
  }, []);
  // #endregion

  return <GoogleAnalytics />;
}
