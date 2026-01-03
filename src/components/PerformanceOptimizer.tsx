"use client";

import { useEffect } from "react";

export default function PerformanceOptimizer() {
  useEffect(() => {
    // Garantir que só executa no client
    if (typeof window === "undefined" || typeof document === "undefined") {
      return;
    }

    // Otimizações de performance para reduzir reflows forçados
    const optimizePerformance = () => {
      // Preload de recursos críticos
      const preloadCriticalResources = () => {
        // Preload da imagem LCP
        const lcpImage = document.createElement("link");
        lcpImage.rel = "preload";
        lcpImage.as = "image";
        lcpImage.href = "/images/foto-karine-home-page.webp";
        lcpImage.fetchPriority = "high";
        document.head.appendChild(lcpImage);
      };

      // Otimizar animações para reduzir reflows
      const optimizeAnimations = () => {
        // Usar transform em vez de mudanças de layout
        const style = document.createElement("style");
        style.textContent = `
          * {
            will-change: auto;
          }
          
          .motion-div {
            will-change: transform, opacity;
          }
          
          /* Reduzir reflows forçados */
          .performance-optimized {
            contain: layout style paint;
          }
          
          /* Otimizações específicas para reduzir reflow */
          .hero-section {
            contain: layout style paint;
            will-change: auto;
          }
          
          .service-card {
            contain: layout style;
            will-change: auto;
          }
          
          .button {
            contain: layout style;
            will-change: auto;
          }
          
          /* Evitar reflows em animações */
          .animate-transform {
            transform: translateZ(0);
            backface-visibility: hidden;
            perspective: 1000px;
          }
          
          /* Otimizar scroll */
          .scroll-container {
            contain: layout style paint;
            overflow-anchor: none;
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
        let resizeTimeout: NodeJS.Timeout;
        const debouncedResize = () => {
          clearTimeout(resizeTimeout);
          resizeTimeout = setTimeout(() => {
            // Apenas operações que não causam reflow
            document.documentElement.style.setProperty(
              "--vh",
              `${window.innerHeight * 0.01}px`,
            );
          }, 16); // ~60fps
        };

        // Otimizar scroll
        let scrollTimeout: NodeJS.Timeout;
        const debouncedScroll = () => {
          clearTimeout(scrollTimeout);
          scrollTimeout = setTimeout(() => {
            // Operações de scroll otimizadas
            const scrollTop =
              window.pageYOffset || document.documentElement.scrollTop;
            document.documentElement.style.setProperty(
              "--scroll-y",
              `${scrollTop}px`,
            );
          }, 16);
        };

        // Adicionar listeners otimizados
        window.addEventListener("resize", debouncedResize, { passive: true });
        window.addEventListener("scroll", debouncedScroll, { passive: true });

        // Cleanup
        return () => {
          window.removeEventListener("resize", debouncedResize);
          window.removeEventListener("scroll", debouncedScroll);
          clearTimeout(resizeTimeout);
          clearTimeout(scrollTimeout);
        };
      };

      // Executar otimizações
      preloadCriticalResources();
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
