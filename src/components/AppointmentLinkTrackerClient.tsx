"use client";

import { useEffect } from "react";

/**
 * Componente simplificado para rastrear links de agendamento
 * Carrega tudo dinamicamente apenas no cliente para evitar problemas de SSR
 */
export default function AppointmentLinkTrackerClient() {
  useEffect(() => {
    // Só executar no cliente
    if (typeof window === "undefined") return;

    // Importar e executar tudo dinamicamente apenas no cliente
    Promise.all([import("@/lib/trackDirectAppointmentLinks")])
      .then(([trackingModule]) => {
        const { trackDirectAppointmentLinks } = trackingModule;

        // Função para rastrear links diretos
        const setupTracking = () => {
          try {
            trackDirectAppointmentLinks();
          } catch (error) {
            if (process.env.NODE_ENV === "development") {
              console.warn("Failed to track appointment links:", error);
            }
          }
        };

        let debounceTimeout: NodeJS.Timeout | null = null;

        // Função debounced para evitar muitas chamadas
        const debouncedSetupTracking = () => {
          if (debounceTimeout) {
            clearTimeout(debounceTimeout);
          }
          debounceTimeout = setTimeout(setupTracking, 300);
        };

        // Rastrear links diretos após um pequeno delay inicial
        const initialTimeout = setTimeout(setupTracking, 500);

        // Re-rastrear após mudanças no DOM (SPA navigation)
        let observer: MutationObserver | null = null;

        if (document.body) {
          observer = new MutationObserver(() => {
            debouncedSetupTracking();
          });

          observer.observe(document.body, {
            childList: true,
            subtree: true,
          });
        }

        // Re-rastrear quando a rota mudar (Next.js SPA)
        setupTracking();

        // Cleanup
        return () => {
          if (initialTimeout) {
            clearTimeout(initialTimeout);
          }
          if (debounceTimeout) {
            clearTimeout(debounceTimeout);
          }
          if (observer) {
            observer.disconnect();
          }
        };
      })
      .catch((error) => {
        // Silenciosamente falhar se não conseguir carregar
        if (process.env.NODE_ENV === "development") {
          console.warn("Failed to load appointment tracking:", error);
        }
      });
  }, []);

  return null;
}
