"use client";

import { useEffect } from "react";
import { logger } from "@/lib/logger";

export function useServiceWorker() {
  useEffect(() => {
    // Service Worker apenas em produção
    if (
      process.env.NODE_ENV !== "production" ||
      typeof window === "undefined" ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }

    // Registrar Service Worker
    navigator.serviceWorker
      .register("/sw.js")
      .then((registration) => {
        logger.info("Service Worker registrado", {
          component: "ServiceWorker",
          data: { scope: registration.scope },
        });

        // Verificar atualizações
        registration.addEventListener("updatefound", () => {
          const newWorker = registration.installing;

          newWorker?.addEventListener("statechange", () => {
            if (
              newWorker.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              // Nova versão disponível
              logger.info("Nova versão do Service Worker disponível", {
                component: "ServiceWorker",
              });
            }
          });
        });
      })
      .catch((error) => {
        logger.error("Erro ao registrar Service Worker", {
          component: "ServiceWorker",
          data: error,
        });
      });

    // Cleanup
    return () => {
      // Não fazer unregister no cleanup para manter cache
    };
  }, []);
}
