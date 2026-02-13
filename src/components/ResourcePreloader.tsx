"use client";

import { useEffect } from "react";

export default function ResourcePreloader() {
  useEffect(() => {
    // Usar requestIdleCallback para evitar reflows forçados
    // Otimizado: timeout menor para evitar acúmulo de callbacks
    const scheduleWork = (callback: () => void, timeout = 1000) => {
      if (window.requestIdleCallback) {
        window.requestIdleCallback(callback, { timeout });
      } else {
        // Usar requestAnimationFrame ao invés de setTimeout(0) para melhor performance
        requestAnimationFrame(() => {
          requestAnimationFrame(callback);
        });
      }
    };

    // Carregar CSS não críticos de forma não bloqueante
    // Otimizado: usar preload + onload para evitar render-blocking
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

        // Usar preload primeiro para não bloquear renderização
        const preloadLink = document.createElement("link");
        preloadLink.rel = "preload";
        preloadLink.as = "style";
        preloadLink.href = href;
        document.head.appendChild(preloadLink);

        // Depois converter para stylesheet após preload
        preloadLink.onload = () => {
          const styleLink = document.createElement("link");
          styleLink.rel = "stylesheet";
          styleLink.href = href;
          styleLink.media = "all";
          document.head.appendChild(styleLink);
          // Remover preload após converter
          preloadLink.remove();
        };
      });
    };

    // REMOVIDO: Preload da imagem LCP via JavaScript
    // O preload já está no <head> do layout.tsx, que é mais eficiente
    // Duplicar aqui causa overhead desnecessário

    // Preload de outras imagens críticas - usar requestIdleCallback
    // REDUZIDO: Apenas logo crítico, outras serão carregadas sob demanda
    scheduleWork(() => {
      // Apenas logo crítico - reduzir preloads desnecessários
      const link = document.createElement("link");
      link.rel = "preload";
      link.as = "image";
      link.href = "/images/logo-tranparente-e-circular.webp";
      link.crossOrigin = "anonymous";
      document.head.appendChild(link);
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

    // REMOVIDO: Preload de recursos não críticos
    // Esses recursos serão carregados sob demanda via lazy loading
    // Reduz warnings de preload não usado

    // REMOVIDO: Preload de recursos não críticos
    // Esses recursos serão carregados sob demanda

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
