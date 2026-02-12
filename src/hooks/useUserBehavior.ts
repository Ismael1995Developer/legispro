"use client";

import { useState, useEffect, useCallback } from "react";
import { useCookieConsent } from "./useCookieConsent";

interface UserPreferences {
  visitedServices: string[];
  mostVisitedServices: Array<{ serviceId: string; count: number }>;
  lastVisitedPage?: string;
  location?: {
    city: string;
    state: string;
    country: string;
  };
}

const STORAGE_KEY = "user-behavior";
const STORAGE_EXPIRY = 90 * 24 * 60 * 60 * 1000; // 90 dias

export function useUserBehavior() {
  // #region agent log
  if (typeof window !== "undefined") {
    fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: "useUserBehavior.ts:start",
        message: "Hook started",
        data: { windowDefined: true },
        timestamp: Date.now(),
        runId: "run1",
        hypothesisId: "E",
      }),
    }).catch(() => {});
  }
  // #endregion

  // Hooks devem ser chamados no nível superior
  const { preferences, hasConsent } = useCookieConsent();

  // #region agent log
  if (typeof window !== "undefined") {
    fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: "useUserBehavior.ts:afterCookieConsent",
        message: "useCookieConsent called",
        data: {
          hasPreferences: !!preferences,
          hasHasConsent: hasConsent !== undefined,
          analytics: preferences?.analytics,
        },
        timestamp: Date.now(),
        runId: "run1",
        hypothesisId: "F",
      }),
    }).catch(() => {});
  }
  // #endregion

  const [userPreferences, setUserPreferences] = useState<UserPreferences>({
    visitedServices: [],
    mostVisitedServices: [],
  });

  // Carregar preferências do localStorage
  useEffect(() => {
    // #region agent log
    if (typeof window !== "undefined") {
      fetch(
        "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "useUserBehavior.ts:useEffect",
            message: "Loading preferences",
            data: {
              windowDefined: true,
              hasConsent,
              analytics: preferences?.analytics,
            },
            timestamp: Date.now(),
            runId: "run1",
            hypothesisId: "M",
          }),
        },
      ).catch(() => {});
    }
    // #endregion

    if (typeof window === "undefined" || typeof localStorage === "undefined")
      return;
    if (!hasConsent || !preferences?.analytics) return;

    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const data = JSON.parse(stored);
        // Verificar se não expirou
        if (data.timestamp && Date.now() - data.timestamp < STORAGE_EXPIRY) {
          setUserPreferences(data);
          // #region agent log
          fetch(
            "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                location: "useUserBehavior.ts:loaded",
                message: "Preferences loaded",
                data: { visitedCount: data.visitedServices?.length || 0 },
                timestamp: Date.now(),
                runId: "run1",
                hypothesisId: "N",
              }),
            },
          ).catch(() => {});
          // #endregion
        } else {
          localStorage.removeItem(STORAGE_KEY);
        }
      }
    } catch (error) {
      // #region agent log
      if (typeof window !== "undefined") {
        fetch(
          "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              location: "useUserBehavior.ts:error",
              message: "Error loading preferences",
              data: { error: String(error) },
              timestamp: Date.now(),
              runId: "run1",
              hypothesisId: "O",
            }),
          },
        ).catch(() => {});
      }
      // #endregion
      console.error("Erro ao carregar preferências do usuário:", error);
    }
  }, [hasConsent, preferences?.analytics]);

  // Registrar visita a uma página
  const trackPageVisit = useCallback(
    (path: string, serviceId?: string) => {
      if (typeof window === "undefined") return;
      if (!hasConsent || !preferences?.analytics) return;

      try {
        // Carregar dados atuais do localStorage para garantir sincronização
        const stored = localStorage.getItem(STORAGE_KEY);
        const current: UserPreferences = stored
          ? JSON.parse(stored)
          : {
              visitedServices: [],
              mostVisitedServices: [],
            };

        const serviceIdToTrack = serviceId || path.split("/").pop() || "";

        // Adicionar serviço visitado
        if (
          serviceIdToTrack &&
          !current.visitedServices.includes(serviceIdToTrack)
        ) {
          current.visitedServices.push(serviceIdToTrack);
        }

        // Atualizar contagem de serviços mais visitados
        const existingIndex = current.mostVisitedServices.findIndex(
          (s) => s.serviceId === serviceIdToTrack,
        );

        if (existingIndex >= 0) {
          current.mostVisitedServices[existingIndex].count += 1;
        } else if (serviceIdToTrack) {
          current.mostVisitedServices.push({
            serviceId: serviceIdToTrack,
            count: 1,
          });
        }

        // Ordenar por contagem
        current.mostVisitedServices.sort((a, b) => b.count - a.count);

        // Atualizar última página visitada
        current.lastVisitedPage = path;

        // Salvar no localStorage
        const dataToStore = {
          ...current,
          timestamp: Date.now(),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(dataToStore));
        setUserPreferences(current);
      } catch (error) {
        console.error("Erro ao rastrear visita:", error);
      }
    },
    [hasConsent, preferences?.analytics],
  );

  // Obter serviços mais visitados
  const getMostVisitedServices = useCallback(
    (limit: number = 3) => {
      return userPreferences.mostVisitedServices.slice(0, limit);
    },
    [userPreferences.mostVisitedServices],
  );

  // Obter serviços recomendados (baseado em comportamento)
  const getRecommendedServices = useCallback(
    (excludeIds: string[] = [], limit: number = 3) => {
      const visited = userPreferences.visitedServices;
      if (visited.length === 0) return [];

      // Lógica de recomendação baseada em serviços relacionados
      const serviceRelations: Record<string, string[]> = {
        trabalho: ["previdenciario", "civel"],
        familia: ["civel", "previdenciario"],
        criminal: ["penal"],
        penal: ["criminal"],
        previdenciario: ["trabalho", "civel"],
        civil: ["trabalho", "familia"],
        civel: ["trabalho", "familia"],
        empresarial: ["civel", "trabalho"],
      };

      const recommendations: string[] = [];
      visited.forEach((serviceId) => {
        const related = serviceRelations[serviceId] || [];
        related.forEach((relatedId) => {
          if (
            !excludeIds.includes(relatedId) &&
            !visited.includes(relatedId) &&
            !recommendations.includes(relatedId)
          ) {
            recommendations.push(relatedId);
          }
        });
      });

      return recommendations.slice(0, limit);
    },
    [userPreferences.visitedServices],
  );

  // #region agent log
  if (typeof window !== "undefined") {
    fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: "useUserBehavior.ts:return",
        message: "Returning hook result",
        data: {
          hasTrackPageVisit: !!trackPageVisit,
          hasGetMostVisitedServices: !!getMostVisitedServices,
          hasGetRecommendedServices: !!getRecommendedServices,
          hasData: userPreferences.visitedServices.length > 0,
        },
        timestamp: Date.now(),
        runId: "run1",
        hypothesisId: "H",
      }),
    }).catch(() => {});
  }
  // #endregion

  return {
    userPreferences,
    trackPageVisit,
    getMostVisitedServices,
    getRecommendedServices,
    hasData: userPreferences.visitedServices.length > 0,
  };
}
