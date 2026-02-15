"use client";

import { useEffect } from "react";

export default function PerformanceOptimizer() {
  useEffect(() => {
    let styleElement: HTMLStyleElement | null = null;
    let imageObserver: IntersectionObserver | null = null;
    let resizeTimeout: ReturnType<typeof setTimeout> | null = null;
    let lastResizeTime = 0;
    let initialized = false;

    const throttledResize = () => {
      const now = Date.now();
      if (now - lastResizeTime < 250) {
        if (resizeTimeout) clearTimeout(resizeTimeout);
        resizeTimeout = setTimeout(throttledResize, 250);
        return;
      }

      lastResizeTime = now;
      const vh = window.innerHeight * 0.01;
      requestAnimationFrame(() => {
        document.documentElement.style.setProperty("--vh", `${vh}px`);
      });
    };

    const optimizeAnimations = () => {
      if (styleElement) return;

      styleElement = document.createElement("style");
      styleElement.textContent = `
        /* Otimizacoes dinamicas de performance */
        .motion-div {
          will-change: transform, opacity;
        }
      `;
      document.head.appendChild(styleElement);
    };

    const lazyLoadImages = () => {
      if (!("IntersectionObserver" in window)) return;

      if (imageObserver) {
        imageObserver.disconnect();
      }

      imageObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;

          const img = entry.target as HTMLImageElement;
          const dataSrc = img.dataset.src;
          if (dataSrc) {
            img.src = dataSrc;
            img.removeAttribute("data-src");
          }
          observer.unobserve(img);
        });
      });

      document.querySelectorAll("img[data-src]").forEach((img) => {
        imageObserver?.observe(img);
      });
    };

    const initOptimizations = () => {
      if (initialized) return;
      initialized = true;

      optimizeAnimations();
      lazyLoadImages();
      window.addEventListener("resize", throttledResize, { passive: true });
      throttledResize();
    };

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initOptimizations);
    } else {
      initOptimizations();
    }

    return () => {
      document.removeEventListener("DOMContentLoaded", initOptimizations);
      window.removeEventListener("resize", throttledResize);
      if (resizeTimeout) clearTimeout(resizeTimeout);
      if (imageObserver) imageObserver.disconnect();
      if (styleElement) styleElement.remove();
    };
  }, []);

  return null;
}
