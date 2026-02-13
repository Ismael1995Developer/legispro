"use client";

import { useEffect, useState } from "react";

/**
 * Versão simplificada do AppointmentLinkTracker
 * Carrega a função de tracking apenas no cliente
 */
export default function AppointmentLinkTrackerSimple() {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    // Garantir que está no cliente antes de continuar
    if (typeof window === "undefined") return;
    setIsMounted(true);
  }, []);

  useEffect(() => {
    // Só executar no cliente e após o mount
    if (typeof window === "undefined" || !isMounted) return;

    let initialTimeout: NodeJS.Timeout | null = null;
    let debounceTimeout: NodeJS.Timeout | null = null;
    let observer: MutationObserver | null = null;

    // Importar dinamicamente apenas no cliente
    import("@/lib/trackDirectAppointmentLinks")
      .then((module) => {
        const { trackDirectAppointmentLinks } = module;

        // Função para rastrear links diretos
        const setupTracking = () => {
          trackDirectAppointmentLinks();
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
        observer = new MutationObserver(() => {
          debouncedSetupTracking();
        });

        if (document.body) {
          observer.observe(document.body, {
            childList: true,
            subtree: true,
          });
        }

        // Re-rastrear quando a rota mudar (Next.js SPA)
        setupTracking();
      })
      .catch((error) => {
        // Silenciosamente falhar se não conseguir carregar
        if (process.env.NODE_ENV === "development") {
          console.warn("Failed to load appointment tracking:", error);
        }
      });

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
  }, [isMounted]);

  // Não renderizar nada até estar montado
  if (!isMounted) {
    return null;
  }

  return null;
}
