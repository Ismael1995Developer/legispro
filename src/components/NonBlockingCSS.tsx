"use client";

import { useEffect } from "react";

/**
 * Componente para carregar CSS de forma não bloqueante
 * Isso melhora o FCP e LCP ao não bloquear a renderização inicial
 */
export default function NonBlockingCSS() {
  useEffect(() => {
    // Verificar se estamos no cliente
    if (typeof window === "undefined" || typeof document === "undefined") {
      return;
    }

    // Carregar CSS não crítico de forma assíncrona após o carregamento inicial
    const loadNonCriticalCSS = () => {
      // Lista de CSS não críticos que podem ser carregados depois
      const nonCriticalCSS = [
        "/css/accessibility.css",
        // Adicione outros CSS não críticos aqui
      ];

      nonCriticalCSS.forEach((href) => {
        // Verificar se já foi carregado
        if (document.querySelector(`link[href="${href}"]`)) {
          return;
        }

        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        link.media = "print"; // Carregar como print primeiro (não bloqueia)
        link.onload = () => {
          // Mudar para all após carregar
          link.media = "all";
        };
        document.head.appendChild(link);
      });
    };

    // Carregar após o evento load (quando a página já está renderizada)
    if (document.readyState === "complete") {
      loadNonCriticalCSS();
    } else {
      window.addEventListener("load", loadNonCriticalCSS, { once: true });
    }

    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("load", loadNonCriticalCSS);
      }
    };
  }, []);

  return null;
}
