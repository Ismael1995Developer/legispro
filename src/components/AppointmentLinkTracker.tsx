"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { trackDirectAppointmentLinks } from "@/lib/trackDirectAppointmentLinks";

/**
 * Componente para rastrear automaticamente todos os links de agendamento
 * Funciona tanto com componentes AgendarConsultaButton quanto links diretos
 */
export default function AppointmentLinkTracker() {
  const pathname = usePathname();

  useEffect(() => {
    // Aguardar DOM estar pronto
    if (typeof window === "undefined") return;

    // Função para rastrear links diretos
    const setupTracking = () => {
      trackDirectAppointmentLinks();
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
    const observer = new MutationObserver(() => {
      debouncedSetupTracking();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    // Re-rastrear quando a rota mudar (Next.js SPA)
    setupTracking();

    return () => {
      clearTimeout(initialTimeout);
      if (debounceTimeout) {
        clearTimeout(debounceTimeout);
      }
      observer.disconnect();
    };
  }, [pathname]); // Re-executar quando a rota mudar

  return null;
}
