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
  categoryClicks?: Array<{ categoryId: string; count: number }>;
  serviceCardClicks?: Array<{
    serviceId: string;
    categoryId: string;
    count: number;
  }>;
}

const STORAGE_KEY = "user-behavior";
const STORAGE_EXPIRY = 90 * 24 * 60 * 60 * 1000; // 90 dias

export function useUserBehavior() {
  // Hooks devem ser chamados no nível superior
  const {
    preferences,
    hasConsent,
    isLoading: isConsentLoading,
  } = useCookieConsent();

  const [userPreferences, setUserPreferences] = useState<UserPreferences>({
    visitedServices: [],
    mostVisitedServices: [],
    categoryClicks: [],
    serviceCardClicks: [],
  });
  const [isLoading, setIsLoading] = useState(true);

  // Carregar preferências do localStorage
  useEffect(() => {
    // Aguardar consentimento ser carregado
    if (isConsentLoading) return;

    if (typeof window === "undefined" || typeof localStorage === "undefined") {
      setIsLoading(false);
      return;
    }

    if (!hasConsent || !preferences?.analytics) {
      setIsLoading(false);
      return;
    }

    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const data = JSON.parse(stored);
        // Verificar se não expirou
        if (data.timestamp && Date.now() - data.timestamp < STORAGE_EXPIRY) {
          // Garantir compatibilidade com dados existentes
          setUserPreferences({
            visitedServices: data.visitedServices || [],
            mostVisitedServices: data.mostVisitedServices || [],
            lastVisitedPage: data.lastVisitedPage,
            location: data.location,
            categoryClicks: data.categoryClicks || [],
            serviceCardClicks: data.serviceCardClicks || [],
          });
        } else {
          localStorage.removeItem(STORAGE_KEY);
        }
      }
    } catch (error) {
      console.error("Erro ao carregar preferências do usuário:", error);
    } finally {
      setIsLoading(false);
    }
  }, [hasConsent, preferences?.analytics, isConsentLoading]);

  // Registrar visita a uma página
  const trackPageVisit = useCallback(
    (path: string, serviceId?: string) => {
      if (typeof window === "undefined" || typeof localStorage === "undefined")
        return;
      if (isLoading || isConsentLoading) return;
      if (!hasConsent || !preferences?.analytics) return;

      try {
        // Carregar dados atuais do localStorage para garantir sincronização
        const stored = localStorage.getItem(STORAGE_KEY);
        const current: UserPreferences = stored
          ? {
              ...JSON.parse(stored),
              categoryClicks: JSON.parse(stored).categoryClicks || [],
              serviceCardClicks: JSON.parse(stored).serviceCardClicks || [],
            }
          : {
              visitedServices: [],
              mostVisitedServices: [],
              categoryClicks: [],
              serviceCardClicks: [],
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
    [hasConsent, preferences?.analytics, isLoading, isConsentLoading],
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

  // Rastrear clique em categoria
  const trackCategoryClick = useCallback(
    (categoryId: string) => {
      if (typeof window === "undefined" || typeof localStorage === "undefined")
        return;
      if (isLoading || isConsentLoading) return;
      if (!hasConsent || !preferences?.analytics) return;

      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        const current: UserPreferences = stored
          ? {
              ...JSON.parse(stored),
              categoryClicks: JSON.parse(stored).categoryClicks || [],
              serviceCardClicks: JSON.parse(stored).serviceCardClicks || [],
            }
          : {
              visitedServices: [],
              mostVisitedServices: [],
              categoryClicks: [],
              serviceCardClicks: [],
            };

        // Atualizar contagem de cliques na categoria
        const categoryClicks = current.categoryClicks || [];
        const existingIndex = categoryClicks.findIndex(
          (c) => c.categoryId === categoryId,
        );

        if (existingIndex >= 0) {
          categoryClicks[existingIndex].count += 1;
        } else {
          categoryClicks.push({ categoryId, count: 1 });
        }

        // Ordenar por contagem
        categoryClicks.sort((a, b) => b.count - a.count);

        // Atualizar estado
        const updated: UserPreferences = {
          ...current,
          categoryClicks,
        };

        // Salvar no localStorage
        const dataToStore = {
          ...updated,
          timestamp: Date.now(),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(dataToStore));
        setUserPreferences(updated);
      } catch (error) {
        console.error("Erro ao rastrear clique em categoria:", error);
      }
    },
    [hasConsent, preferences?.analytics, isLoading, isConsentLoading],
  );

  // Rastrear clique em card de serviço
  const trackServiceCardClick = useCallback(
    (serviceId: string, categoryId: string) => {
      if (typeof window === "undefined" || typeof localStorage === "undefined")
        return;
      if (isLoading || isConsentLoading) return;
      if (!hasConsent || !preferences?.analytics) return;

      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        const current: UserPreferences = stored
          ? {
              ...JSON.parse(stored),
              categoryClicks: JSON.parse(stored).categoryClicks || [],
              serviceCardClicks: JSON.parse(stored).serviceCardClicks || [],
            }
          : {
              visitedServices: [],
              mostVisitedServices: [],
              categoryClicks: [],
              serviceCardClicks: [],
            };

        // Atualizar contagem de cliques no card
        const serviceCardClicks = current.serviceCardClicks || [];
        const existingIndex = serviceCardClicks.findIndex(
          (s) => s.serviceId === serviceId && s.categoryId === categoryId,
        );

        if (existingIndex >= 0) {
          serviceCardClicks[existingIndex].count += 1;
        } else {
          serviceCardClicks.push({ serviceId, categoryId, count: 1 });
        }

        // Ordenar por contagem
        serviceCardClicks.sort((a, b) => b.count - a.count);

        // Atualizar estado
        const updated: UserPreferences = {
          ...current,
          serviceCardClicks,
        };

        // Salvar no localStorage
        const dataToStore = {
          ...updated,
          timestamp: Date.now(),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(dataToStore));
        setUserPreferences(updated);
      } catch (error) {
        console.error("Erro ao rastrear clique em card de serviço:", error);
      }
    },
    [hasConsent, preferences?.analytics, isLoading, isConsentLoading],
  );

  return {
    userPreferences,
    trackPageVisit,
    trackCategoryClick,
    trackServiceCardClick,
    getMostVisitedServices,
    getRecommendedServices,
    hasData: userPreferences.visitedServices.length > 0,
    isLoading,
  };
}
