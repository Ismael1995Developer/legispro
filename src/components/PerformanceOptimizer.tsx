"use client";

import { useEffect } from "react";

export default function PerformanceOptimizer() {
  useEffect(() => {
    // Otimizações de performance para reduzir reflows forçados
    // Nota: Preload de recursos críticos é feito pelo ResourcePreloader
    const optimizePerformance = () => {
      // Otimizar animações para reduzir reflows
      // Nota: Estilos principais já estão no globals.css, apenas adicionar otimizações específicas
      const optimizeAnimations = () => {
        // Apenas adicionar otimizações dinâmicas que não podem estar no CSS estático
        const style = document.createElement("style");
        style.textContent = `
          /* Otimizações dinâmicas de performance */
          .motion-div {
            will-change: transform, opacity;
          }
        `;
        document.head.appendChild(style);
      };

      // Lazy load de imagens não críticas
      const lazyLoadImages = () => {
        if ("IntersectionObserver" in window) {
          const imageObserver = new IntersectionObserver(
            (entries, observer) => {
              entries.forEach((entry) => {
                if (entry.isIntersecting) {
                  const img = entry.target as HTMLImageElement;
                  if (img.dataset.src) {
                    img.src = img.dataset.src;
                    img.removeAttribute("data-src");
                    observer.unobserve(img);
                  }
                }
              });
            },
          );

          document.querySelectorAll("img[data-src]").forEach((img) => {
            imageObserver.observe(img);
          });
        }
      };

      // Otimizar reflows forçados
      const optimizeReflows = () => {
        // Throttle agressivo para reduzir chamadas
        let resizeTimeout: NodeJS.Timeout | null = null;
        let lastResizeTime = 0;
        const throttledResize = () => {
          const now = Date.now();
          if (now - lastResizeTime < 250) {
            // Throttle de 250ms
            if (resizeTimeout) clearTimeout(resizeTimeout);
            resizeTimeout = setTimeout(throttledResize, 250);
            return;
          }
          lastResizeTime = now;
          // Usar RAF apenas para escrever, não ler
          // Cachear valor ANTES de RAF para evitar leitura dentro do handler
          const vh = window.innerHeight * 0.01;
          requestAnimationFrame(() => {
            document.documentElement.style.setProperty("--vh", `${vh}px`);
          });
        };

        // Throttle agressivo para scroll - remover completamente se não for crítico
        // Scroll tracking já é feito por outros componentes, não precisamos duplicar
        // Removido para reduzir overhead

        // Adicionar listeners otimizados apenas para resize
        window.addEventListener("resize", throttledResize, { passive: true });

        // Cleanup
        return () => {
          window.removeEventListener("resize", throttledResize);
          if (resizeTimeout) clearTimeout(resizeTimeout);
        };
      };

      // Executar otimizações (preload já é feito pelo ResourcePreloader)
      optimizeAnimations();
      lazyLoadImages();
      const cleanupReflows = optimizeReflows();

      // Cleanup
      return () => {
        if (cleanupReflows) cleanupReflows();
      };
    };

    // Executar após o DOM estar pronto
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", optimizePerformance);
    } else {
      optimizePerformance();
    }

    // Cleanup
    return () => {
      document.removeEventListener("DOMContentLoaded", optimizePerformance);
    };
  }, []);

  return null;
}
