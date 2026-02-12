"use client";

import dynamic from "next/dynamic";

// Client Component wrapper para PageViewTracker
// Usa dynamic import com ssr: false
const PageViewTracker = dynamic(() => import("@/components/PageViewTracker"), {
  ssr: false, // Não renderizar no servidor
});

export default function PageViewTrackerClient() {
  return <PageViewTracker />;
}
