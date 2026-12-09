"use client";

import { LandingBento, LandingShowcase, LandingSteps } from "./LandingSections";
import { LandingVideos } from "./LandingVideos";

/**
 * Demonstração interativa, módulos, vídeos e passos: pesados e sem preço.
 * Planos e extras não moram aqui; chegam no HTML (`LandingOfferSections`).
 */
export function LandingDeferred() {
  return (
    <>
      <LandingShowcase />
      <LandingBento />
      <LandingVideos />
      <LandingSteps />
    </>
  );
}
