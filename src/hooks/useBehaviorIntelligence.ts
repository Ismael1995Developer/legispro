/**
 * Hook unificado para inteligência comportamental
 * Integra captura, scoring, classificação e disparo automático
 */

"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { usePathname } from "next/navigation";
import { useCookieConsent } from "./useCookieConsent";
import {
  initPageTracking,
  finalizePageTracking,
  trackCalculatorUse,
  trackAssistantUse,
  trackWhatsAppClick,
  trackAppointmentClick,
  trackNewsletter as trackNewsletterEvent,
} from "@/lib/behavior-tracker/event-tracker";
import {
  loadBehaviorData,
  saveBehaviorData,
  updateProvidedData,
  type UserBehaviorData,
} from "@/lib/behavior-tracker/storage-manager";
import {
  classifyCurrentLead,
  type ClassificationResult,
} from "@/lib/behavior-tracker/classifier";
import { sendHotLeadAlert } from "@/lib/behavior-tracker/email-alert";
import {
  getOrCreateUserId,
  associateEmailToUserId,
} from "@/lib/behavior-tracker/uuid-manager";
import { shouldIgnoreTrackingSession } from "@/lib/behavior-tracker/client-bot-guard";
import { behaviorDebug } from "@/lib/behavior-tracker/debug";

export interface BehaviorIntelligence {
  data: UserBehaviorData | null;
  classification: ClassificationResult | null;
  isLoading: boolean;
  trackCalculator: (data: {
    inputs: Record<string, unknown>;
    result?: Record<string, unknown>;
  }) => void;
  trackAssistant: (flow: string[]) => void;
  trackWhatsApp: (input: {
    origin: string;
    label?: string;
    elementType?: "button" | "link" | "cta" | "other";
  }) => void;
  trackAppointment: (input: {
    origin: string;
    label?: string;
    elementType?: "button" | "link" | "cta" | "other";
  }) => void;
  trackNewsletter: (email: string) => void;
  updateUserData: (data: {
    name?: string;
    email?: string;
    phone?: string;
    consent?: boolean;
  }) => void;
}

function normalizeName(value?: string): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim();
  return normalized || undefined;
}

function normalizeEmail(value?: string): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim().toLowerCase();
  return normalized || undefined;
}

function normalizePhone(value?: string): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim();
  return normalized || undefined;
}

export function useBehaviorIntelligence(): BehaviorIntelligence {
  const pathname = usePathname();
  const {
    hasConsent,
    preferences,
    isLoading: isConsentLoading,
  } = useCookieConsent();

  const [data, setData] = useState<UserBehaviorData | null>(null);
  const [classification, setClassification] =
    useState<ClassificationResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const isAlertDispatchingRef = useRef(false);

  // Carregar dados iniciais
  useEffect(() => {
    // Só executar no cliente
    if (typeof window === "undefined") {
      setIsLoading(false);
      return;
    }

    if (isConsentLoading) return;

    if (!hasConsent || !preferences?.analytics) {
      behaviorDebug("tracking:disabled_by_consent", {
        hasConsent,
        analyticsConsent: Boolean(preferences?.analytics),
      });
      setIsLoading(false);
      return;
    }

    if (shouldIgnoreTrackingSession()) {
      behaviorDebug("tracking:disabled_bot_session", {
        reason: "client_bot_guard",
      });
      setIsLoading(false);
      return;
    }

    // Garantir que código de rastreio existe.
    const trackingCode = getOrCreateUserId();

    // Carregar dados
    const loaded = loadBehaviorData();
    if (loaded) {
      setData(loaded);
      // Classificar
      const classified = classifyCurrentLead();
      setClassification(classified);
      behaviorDebug("behavior:data_loaded", {
        visits: loaded.visits.length,
        score: classified?.scoring.score ?? loaded.score,
        classification:
          classified?.scoring.classification ?? loaded.classification,
      });
    } else {
      // Criar dados iniciais
      const now = Date.now();
      const initial: UserBehaviorData = {
        userId: trackingCode,
        firstVisit: now,
        lastVisit: now,
        visits: [],
        interactions: {
          calculatorUsed: false,
          assistantUsed: false,
          whatsappClicks: 0,
          whatsappOrigins: [],
          whatsappEvents: [],
          schedulingClicks: 0,
          schedulingOrigins: [],
          schedulingEvents: [],
          newsletter: false,
        },
        providedData: {
          consent: false,
        },
        score: 0,
        classification: "cold",
        alertSent: false,
        timestamp: now,
      };
      saveBehaviorData(initial);
      setData(initial);
      behaviorDebug("behavior:data_initialized", {
        userId: initial.userId,
        score: initial.score,
        classification: initial.classification,
      });
    }

    setIsLoading(false);
  }, [hasConsent, preferences?.analytics, isConsentLoading]);

  // Tracking de página
  useEffect(() => {
    // Só executar no cliente
    if (typeof window === "undefined") return;

    if (isLoading || isConsentLoading) return;
    if (!hasConsent || !preferences?.analytics) return;
    if (shouldIgnoreTrackingSession()) return;
    if (!pathname) return;

    // Inicializar tracking da página
    initPageTracking(pathname);

    // Cleanup ao sair da página
    return () => {
      finalizePageTracking();
    };
  }, [
    pathname,
    hasConsent,
    preferences?.analytics,
    isLoading,
    isConsentLoading,
  ]);

  // Verificar e disparar alertas
  useEffect(() => {
    // Só executar no cliente
    if (typeof window === "undefined") return;

    if (isLoading || !classification) return;
    if (shouldIgnoreTrackingSession()) return;
    const shouldSendAgentLog = process.env.NODE_ENV === "development";

    // #region agent log
    if (shouldSendAgentLog) {
      fetch(
        "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            runId: "pre-fix-1",
            hypothesisId: "H2",
            location: "useBehaviorIntelligence.ts:alert_effect",
            message: "Efeito de alerta avaliado",
            data: {
              isLoading,
              shouldAlert: classification.shouldAlert,
              classification: classification.scoring.classification,
              score: classification.scoring.score,
              alertSent: classification.data.alertSent,
            },
            timestamp: Date.now(),
          }),
        },
      ).catch(() => {});
    }
    // #endregion

    if (!classification.shouldAlert) {
      return;
    }

    if (isAlertDispatchingRef.current) {
      return;
    }

    isAlertDispatchingRef.current = true;

    if (classification.shouldAlert) {
      // #region agent log
      if (shouldSendAgentLog) {
        fetch(
          "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              runId: "pre-fix-1",
              hypothesisId: "H3",
              location: "useBehaviorIntelligence.ts:alert_dispatch",
              message: "Disparo de sendHotLeadAlert iniciado",
              data: {
                classification: classification.scoring.classification,
                score: classification.scoring.score,
              },
              timestamp: Date.now(),
            }),
          },
        ).catch(() => {});
      }
      // #endregion

      sendHotLeadAlert(classification)
        .then((success) => {
          // #region agent log
          if (shouldSendAgentLog) {
            fetch(
              "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  runId: "pre-fix-1",
                  hypothesisId: "H3",
                  location: "useBehaviorIntelligence.ts:alert_dispatch_result",
                  message: "Disparo de sendHotLeadAlert finalizado",
                  data: { success },
                  timestamp: Date.now(),
                }),
              },
            ).catch(() => {});
          }
          // #endregion

          behaviorDebug("lead:alert_attempt", {
            success,
            shouldAlert: classification.shouldAlert,
            classification: classification.scoring.classification,
            score: classification.scoring.score,
          });
          if (success) {
            // Marcar alerta como enviado
            saveBehaviorData({ alertSent: true });
            setData((prev) => (prev ? { ...prev, alertSent: true } : null));
          }
        })
        .finally(() => {
          isAlertDispatchingRef.current = false;
        });
    }
  }, [classification, isLoading]);

  useEffect(() => {
    if (!classification) return;
    behaviorDebug("lead:classification_state", {
      score: classification.scoring.score,
      classification: classification.scoring.classification,
      probability: classification.scoring.probability,
      shouldAlert: classification.shouldAlert,
      inferredLegalType: classification.inferredLegalType || "unknown",
    });
  }, [classification]);

  // Funções de tracking
  const trackCalculator = useCallback(
    (trackData: {
      inputs: Record<string, unknown>;
      result?: Record<string, unknown>;
    }) => {
      if (!hasConsent || !preferences?.analytics) return;
      if (shouldIgnoreTrackingSession()) return;

      trackCalculatorUse(trackData);

      // Reclassificar
      const classified = classifyCurrentLead();
      if (classified) {
        setClassification(classified);
        setData(classified.data);
      }
    },
    [hasConsent, preferences?.analytics],
  );

  const trackAssistant = useCallback(
    (flow: string[]) => {
      if (!hasConsent || !preferences?.analytics) return;
      if (shouldIgnoreTrackingSession()) return;

      trackAssistantUse(flow);

      // Reclassificar
      const classified = classifyCurrentLead();
      if (classified) {
        setClassification(classified);
        setData(classified.data);
      }
    },
    [hasConsent, preferences?.analytics],
  );

  const trackWhatsApp = useCallback(
    (input: {
      origin: string;
      label?: string;
      elementType?: "button" | "link" | "cta" | "other";
    }) => {
      if (!hasConsent || !preferences?.analytics) return;
      if (shouldIgnoreTrackingSession()) return;

      trackWhatsAppClick(input);

      // Reclassificar
      const classified = classifyCurrentLead();
      if (classified) {
        setClassification(classified);
        setData(classified.data);
      }
    },
    [hasConsent, preferences?.analytics],
  );

  const trackAppointment = useCallback(
    (input: {
      origin: string;
      label?: string;
      elementType?: "button" | "link" | "cta" | "other";
    }) => {
      if (!hasConsent || !preferences?.analytics) return;
      if (shouldIgnoreTrackingSession()) return;

      trackAppointmentClick(input);

      // Reclassificar
      const classified = classifyCurrentLead();
      if (classified) {
        setClassification(classified);
        setData(classified.data);
      }
    },
    [hasConsent, preferences?.analytics],
  );

  const trackNewsletter = useCallback(
    (email: string) => {
      if (!hasConsent || !preferences?.analytics) return;
      if (shouldIgnoreTrackingSession()) return;
      const normalizedEmail = normalizeEmail(email);
      if (!normalizedEmail) return;

      trackNewsletterEvent(normalizedEmail);

      // Associar email ao userId
      associateEmailToUserId(normalizedEmail);
      updateProvidedData({ email: normalizedEmail });

      // Reclassificar
      const classified = classifyCurrentLead();
      if (classified) {
        setClassification(classified);
        setData(classified.data);
      }
    },
    [hasConsent, preferences?.analytics],
  );

  const updateUserData = useCallback(
    (userData: {
      name?: string;
      email?: string;
      phone?: string;
      consent?: boolean;
    }) => {
      if (!hasConsent || !preferences?.analytics) return;
      if (shouldIgnoreTrackingSession()) return;
      const normalizedName = normalizeName(userData.name);
      const normalizedEmail = normalizeEmail(userData.email);
      const normalizedPhone = normalizePhone(userData.phone);

      updateProvidedData({
        name: normalizedName,
        email: normalizedEmail,
        phone: normalizedPhone,
        consent: userData.consent,
        consentTimestamp: userData.consent ? Date.now() : undefined,
      });

      // Associar email se fornecido
      if (normalizedEmail) {
        associateEmailToUserId(normalizedEmail);
      }

      // Reclassificar
      const classified = classifyCurrentLead();
      if (classified) {
        setClassification(classified);
        setData(classified.data);
      }
    },
    [hasConsent, preferences?.analytics],
  );

  return {
    data,
    classification,
    isLoading,
    trackCalculator,
    trackAssistant,
    trackWhatsApp,
    trackAppointment,
    trackNewsletter,
    updateUserData,
  };
}
