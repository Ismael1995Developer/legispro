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
        // Debounce de eventos que causam reflow
        // Usar requestAnimationFrame para evitar forced reflows
        let resizeRafId: number | null = null;
        const debouncedResize = () => {
          if (resizeRafId !== null) {
            cancelAnimationFrame(resizeRafId);
          }
          resizeRafId = requestAnimationFrame(() => {
            // Apenas operações que não causam reflow
            document.documentElement.style.setProperty(
              "--vh",
              `${window.innerHeight * 0.01}px`,
            );
            resizeRafId = null;
          });
        };

        // Otimizar scroll
        // Usar requestAnimationFrame para evitar forced reflows
        let scrollRafId: number | null = null;
        const debouncedScroll = () => {
          if (scrollRafId !== null) {
            cancelAnimationFrame(scrollRafId);
          }
          scrollRafId = requestAnimationFrame(() => {
            // Operações de scroll otimizadas
            const scrollTop =
              window.pageYOffset || document.documentElement.scrollTop;
            document.documentElement.style.setProperty(
              "--scroll-y",
              `${scrollTop}px`,
            );
            scrollRafId = null;
          });
        };

        // Adicionar listeners otimizados
        window.addEventListener("resize", debouncedResize, { passive: true });
        window.addEventListener("scroll", debouncedScroll, { passive: true });

        // Cleanup
        return () => {
          window.removeEventListener("resize", debouncedResize);
          window.removeEventListener("scroll", debouncedScroll);
          if (resizeRafId !== null) cancelAnimationFrame(resizeRafId);
          if (scrollRafId !== null) cancelAnimationFrame(scrollRafId);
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
