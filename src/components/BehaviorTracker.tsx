/**
 * Componente global de tracking comportamental
 * Carrega em todas as páginas e captura eventos globais
 */

"use client";

import { useBehaviorIntelligence } from "@/hooks/useBehaviorIntelligence";

export default function BehaviorTracker() {
  useBehaviorIntelligence();
  return null;
}
