"use client";

import dynamic from "next/dynamic";

// Wrapper client-safe para GoogleAnalytics
// Usa dynamic import com ssr: false para evitar problemas de SSR
const GoogleAnalytics = dynamic(() => import("./GoogleAnalytics"), {
  ssr: false,
});

export default function GoogleAnalyticsClient() {
  return <GoogleAnalytics />;
}
