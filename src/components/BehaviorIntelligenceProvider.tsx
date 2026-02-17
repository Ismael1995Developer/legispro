"use client";

import { createContext, useContext, type ReactNode } from "react";
import {
  useBehaviorIntelligence,
  type BehaviorIntelligence,
} from "@/hooks/useBehaviorIntelligence";

const noop = () => {};

const fallbackValue: BehaviorIntelligence = {
  data: null,
  classification: null,
  isLoading: false,
  trackCalculator: noop,
  trackAssistant: noop,
  trackWhatsApp: noop,
  trackAppointment: noop,
  trackNewsletter: noop,
  updateUserData: noop,
};

const BehaviorIntelligenceContext =
  createContext<BehaviorIntelligence>(fallbackValue);

export default function BehaviorIntelligenceProvider({
  children,
}: {
  children: ReactNode;
}) {
  const behavior = useBehaviorIntelligence();

  return (
    <BehaviorIntelligenceContext.Provider value={behavior}>
      {children}
    </BehaviorIntelligenceContext.Provider>
  );
}

export function useBehaviorTracking() {
  return useContext(BehaviorIntelligenceContext);
}
