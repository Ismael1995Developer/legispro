"use client";

import { useEffect } from "react";

export default function ResourcePreloader() {
  useEffect(() => {
    // Garantir que só executa no client
    if (typeof window === "undefined") return;

    // Usar requestIdleCallback para evitar reflows forçados
    const scheduleWork = (callback: () => void, timeout = 2000) => {
      if (typeof window.requestIdleCallback !== "undefined") {
        window.requestIdleCallback(callback, { timeout });
      } else {
        setTimeout(callback, 0);
      }
    };

    // Função auxiliar para verificar se um link já existe
    const linkExists = (href: string, rel: string = "preload") => {
      return !!document.querySelector(`link[href="${href}"][rel="${rel}"]`);
    };

    // Carregar CSS não críticos de forma não bloqueante
    const loadNonCriticalCSS = () => {
      const nonCriticalCSS = [
        "/css/accessibility.css",
      ];

      nonCriticalCSS.forEach((href) => {
        // Verificar se já foi carregado
        if (linkExists(href, "stylesheet")) {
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
        link.onerror = () => {
          // Remover link em caso de erro para evitar avisos
          link.remove();
        };
        document.head.appendChild(link);
      });
    };

    // Preload de outras imagens críticas - APENAS se não existirem no head
    scheduleWork(() => {
      const criticalImages = [
        "/images/logo-tranparente-e-circular.webp",
        "/icons/Direito-Penal.webp",
        "/icons/Direito-previdenciario.webp",
        "/icons/Direito-empresarial.webp",
        "/icons/Direito-trabalhista.webp",
      ];

      criticalImages.forEach((src) => {
        // Verificar se já existe no head (para evitar duplicação)
        if (linkExists(src)) {
          return;
        }

        const link = document.createElement("link");
        link.rel = "preload";
        link.as = "image";
        link.href = src;
        link.crossOrigin = "anonymous";
        link.onerror = () => {
          // Remover link em caso de erro para evitar avisos
          link.remove();
        };
        document.head.appendChild(link);
      });
    });

    // Preload de recursos não críticos APENAS após a página estar totalmente carregada
    // e com delay maior para não interferir no carregamento crítico
    const preloadNonCritical = () => {
      scheduleWork(() => {
        const nonCriticalImages = [
          "/icons/Guarda-compartilhada-paga-pensão.webp",
          "/icons/Regulamentação de Visitas.webp",
          "/icons/Divórcio Consensual.webp",
          "/icons/Cobrança e divida.webp",
          "/icons/Indenização-por-Danos-Morais-e-Materiais.webp",
        ];

        nonCriticalImages.forEach((src) => {
          // Verificar se já existe
          if (linkExists(src)) {
            return;
          }

          const link = document.createElement("link");
          link.rel = "preload";
          link.as = "image";
          link.href = src;
          link.crossOrigin = "anonymous";
          link.onerror = () => {
            // Remover link em caso de erro
            link.remove();
          };
          document.head.appendChild(link);
        });
      }, 3000); // Aumentar delay para evitar interferência
    };

    // Preload de recursos não críticos após a página estar totalmente carregada
    if (document.readyState === "complete") {
      preloadNonCritical();
    } else {
      window.addEventListener("load", preloadNonCritical, { once: true });
    }

    // Carregar CSS não crítico após o evento load (quando a página já está renderizada)
    if (document.readyState === "complete") {
      scheduleWork(loadNonCriticalCSS, 1000);
    } else {
      window.addEventListener(
        "load",
        () => {
          scheduleWork(loadNonCriticalCSS, 1000);
        },
        { once: true },
      );
    }
  }, []);

  return null;
}
