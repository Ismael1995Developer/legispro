"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useCookieConsent } from "@/hooks/useCookieConsent";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";

// Dynamic import com SSR desabilitado
// O componente VirtualSecretary já tem lógica de scroll trigger interna
const VirtualSecretary = dynamic(() => import("./VirtualSecretary"), {
  ssr: false,
});

export default function VirtualSecretaryClient() {
  const {
    hasConsent,
    isLoading: isConsentLoading,
  } = useCookieConsent();
  const [shouldRender, setShouldRender] = useState(false);

  // Aguardar consentimento ser carregado
  useEffect(() => {
    if (isConsentLoading) return;

    // Renderizar sempre após verificar o consentimento
    // A secretária virtual é uma funcionalidade essencial, não depende de cookies
    // Aguardar um pouco para não competir com o banner de cookies
    const timer = setTimeout(
      () => {
        setShouldRender(true);
      },
      hasConsent ? 500 : 3000,
    ); // Se já tem consentimento, aguardar menos tempo

    return () => clearTimeout(timer);
  }, [hasConsent, isConsentLoading]);

  // Não renderizar até que o consentimento seja verificado
  if (!shouldRender || isConsentLoading) {
    return null;
  }

  return (
    <ErrorBoundary fallback={null}>
      <VirtualSecretary />
    </ErrorBoundary>
  );
}
