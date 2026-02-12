"use client";

import { useEffect } from "react";
import { localBusinessWithReviews } from "@/lib/structured-data";

/**
 * Componente para integração com Google Business Profile
 * Exibe avaliações e informações do negócio através de Structured Data
 */
export default function GoogleBusinessProfile() {
  useEffect(() => {
    // Adicionar structured data do Google Business Profile
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.text = JSON.stringify(localBusinessWithReviews);
    script.id = "google-business-profile-schema";

    // Remover script anterior se existir
    const existingScript = document.getElementById(
      "google-business-profile-schema",
    );
    if (existingScript) {
      existingScript.remove();
    }

    document.head.appendChild(script);

    return () => {
      const scriptToRemove = document.getElementById(
        "google-business-profile-schema",
      );
      if (scriptToRemove) {
        scriptToRemove.remove();
      }
    };
  }, []);

  // Componente visual opcional para exibir avaliações
  return (
    <div className="hidden" aria-hidden="true">
      {/* Structured data é injetado via script acima */}
      {/* Você pode adicionar um componente visual aqui se desejar */}
    </div>
  );
}
