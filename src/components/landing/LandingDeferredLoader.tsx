"use client";

import dynamic from "next/dynamic";

const LandingDeferred = dynamic(
  () => import("./LandingDeferred").then((mod) => mod.LandingDeferred),
  {
    ssr: false,
    loading: () => <div className="min-h-[40vh]" aria-hidden="true" />,
  },
);

/** Fora do HTML inicial. O navegador pede o bloco só depois da hidratação. */
export function LandingDeferredLoader() {
  return <LandingDeferred />;
}
