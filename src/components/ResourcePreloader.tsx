"use client";

import { useEffect } from "react";

export default function ResourcePreloader() {
  useEffect(() => {
    // REMOVIDO: requestIdleCallback causa violações de setTimeout
    // Usar requestAnimationFrame duplo para garantir execução após paint
    // REMOVIDO: scheduleWork não está sendo usado atualmente
    // const scheduleWork = (callback: () => void) => {
    //   requestAnimationFrame(() => {
    //     requestAnimationFrame(callback);
    //   });
    // };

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

    // REMOVIDO: Preload do logo via JavaScript
    // O preload do logo deve estar no <head> do layout.tsx para ser usado imediatamente
    // Fazer via requestIdleCallback causa delay e warning de "preload não usado"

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
    // Usar requestAnimationFrame ao invés de requestIdleCallback para evitar timeout violations
    const scheduleCSSLoad = () => {
      requestAnimationFrame(() => {
        requestAnimationFrame(loadNonCriticalCSS);
      });
    };

    if (document.readyState === "complete") {
      scheduleCSSLoad();
    } else {
      window.addEventListener("load", scheduleCSSLoad, { once: true });
    }
  }, []);

  return null;
}
