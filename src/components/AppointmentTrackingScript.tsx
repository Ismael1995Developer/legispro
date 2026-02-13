"use client";

import { useEffect } from "react";

/**
 * Componente simplificado para rastrear links de agendamento
 * Evita problemas de SSR ao não usar hooks do Next.js durante inicialização
 */
export default function AppointmentTrackingScript() {
  useEffect(() => {
    // Só executar no cliente
    if (typeof window === "undefined") return;

    let initialTimeout: NodeJS.Timeout | null = null;
    let debounceTimeout: NodeJS.Timeout | null = null;
    let observer: MutationObserver | null = null;

    // Função para carregar e executar o tracking
    const loadTracking = async () => {
      try {
        const { trackDirectAppointmentLinks } = await import(
          "@/lib/trackDirectAppointmentLinks"
        );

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

        // Função debounced para evitar muitas chamadas
        const debouncedSetupTracking = () => {
          if (debounceTimeout) {
            clearTimeout(debounceTimeout);
          }
          debounceTimeout = setTimeout(setupTracking, 300);
        };

        // Rastrear links diretos após um pequeno delay inicial
        initialTimeout = setTimeout(setupTracking, 500);

        // Re-rastrear após mudanças no DOM (SPA navigation)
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
      } catch (error) {
        if (process.env.NODE_ENV === "development") {
          console.warn("Failed to load appointment tracking:", error);
        }
      }
    };

    // Aguardar um pouco antes de carregar para garantir que o DOM está pronto
    const timer = setTimeout(loadTracking, 100);

    // Cleanup
    return () => {
      if (timer) {
        clearTimeout(timer);
      }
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
  }, []);

  return null;
}
