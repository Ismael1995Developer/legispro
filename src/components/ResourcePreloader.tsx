"use client";

import { useEffect } from "react";

export default function ResourcePreloader() {
  useEffect(() => {
    // Usar requestIdleCallback para evitar reflows forçados
    const scheduleWork = (callback: () => void, timeout = 2000) => {
      if (window.requestIdleCallback) {
        window.requestIdleCallback(callback, { timeout });
      } else {
        setTimeout(callback, 0);
      }
    };

    // Carregar CSS não críticos de forma não bloqueante
    const loadNonCriticalCSS = () => {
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

    // Preload da imagem LCP (mais crítica) - fazer imediatamente
    // Mas usar requestIdleCallback para evitar reflow
    scheduleWork(() => {
      const lcpImage = document.createElement("link");
      lcpImage.rel = "preload";
      lcpImage.as = "image";
      lcpImage.href = "/images/foto-karine-home-page.webp";
      lcpImage.crossOrigin = "anonymous";
      // fetchPriority não é suportado em link preload, mas o Image component já tem
      document.head.appendChild(lcpImage);
    }, 0);

    // Preload de outras imagens críticas - usar requestIdleCallback
    scheduleWork(() => {
      const criticalImages = [
        "/images/logo-tranparente-e-circular.webp",
        "/icons/Direito-Penal.webp",
        "/icons/Direito-previdenciario.webp",
        "/icons/Direito-empresarial.webp",
        "/icons/Direito-trabalhista.webp",
      ];

      criticalImages.forEach((src) => {
        const link = document.createElement("link");
        link.rel = "preload";
        link.as = "image";
        link.href = src;
        link.crossOrigin = "anonymous";
        document.head.appendChild(link);
      });
    });

    // Preload de CSS crítico será feito automaticamente pelo Next.js
    // Removido preload manual de CSS para evitar erros 404

    // Converter preload de fontes para stylesheet
    const fontPreload = document.querySelector(
      'link[rel="preload"][as="style"]',
    ) as HTMLLinkElement;
    if (fontPreload) {
      fontPreload.onload = function () {
        (this as HTMLLinkElement).rel = "stylesheet";
      };
    }

    // Preload de JavaScript crítico será feito automaticamente pelo Next.js
    // Removido preload manual de JS para evitar erros 404

    // Preload de fontes locais críticas - já está no head do layout
    // Não precisa fazer aqui para evitar duplicação

    // Preload de recursos não críticos após carregamento da página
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
          const link = document.createElement("link");
          link.rel = "preload";
          link.as = "image";
          link.href = src;
          link.crossOrigin = "anonymous";
          document.head.appendChild(link);
        });
      }, 2000);
    };

    // Preload de recursos não críticos após a página estar totalmente carregada
    if (document.readyState === "complete") {
      preloadNonCritical();
    } else {
      window.addEventListener("load", preloadNonCritical, { once: true });
    }

    // Carregar CSS não crítico após o evento load (quando a página já está renderizada)
    if (document.readyState === "complete") {
      scheduleWork(loadNonCriticalCSS);
    } else {
      window.addEventListener(
        "load",
        () => {
          scheduleWork(loadNonCriticalCSS);
        },
        { once: true },
      );
    }
  }, []);

  return null;
}
