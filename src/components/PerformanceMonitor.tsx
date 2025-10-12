"use client";

import { useEffect } from "react";
import { logger } from "@/lib/logger";

export default function PerformanceMonitor() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;

    // Monitorar Web Vitals
    if ("PerformanceObserver" in window) {
      try {
        // LCP - Largest Contentful Paint
        const lcpObserver = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const lastEntry = entries[entries.length - 1] as PerformanceEntry & {
            renderTime: number;
            loadTime: number;
          };

          const lcp = lastEntry.renderTime || lastEntry.loadTime;

          if (window.gtag) {
            window.gtag("event", "LCP", {
              value: Math.round(lcp),
              metric_id: "lcp",
              metric_value: lcp,
              metric_delta: lcp,
            });
          }
        });

        lcpObserver.observe({
          type: "largest-contentful-paint",
          buffered: true,
        });

        // FID - First Input Delay
        const fidObserver = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          entries.forEach((entry) => {
            const fid =
              (
                entry as PerformanceEntry & {
                  processingStart: number;
                  startTime: number;
                }
              ).processingStart - entry.startTime;

            if (window.gtag) {
              window.gtag("event", "FID", {
                value: Math.round(fid),
                metric_id: "fid",
                metric_value: fid,
                metric_delta: fid,
              });
            }
          });
        });

        fidObserver.observe({ type: "first-input", buffered: true });

        // CLS - Cumulative Layout Shift
        let clsValue = 0;
        const clsObserver = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          entries.forEach((entry) => {
            if (
              !(entry as PerformanceEntry & { hadRecentInput?: boolean })
                .hadRecentInput
            ) {
              clsValue += (entry as PerformanceEntry & { value: number }).value;
            }
          });

          if (window.gtag) {
            window.gtag("event", "CLS", {
              value: Math.round(clsValue * 1000),
              metric_id: "cls",
              metric_value: clsValue,
              metric_delta: clsValue,
            });
          }
        });

        clsObserver.observe({ type: "layout-shift", buffered: true });
      } catch (error) {
        logger.error("Erro ao monitorar Web Vitals", {
          component: "PerformanceMonitor",
          data: error,
        });
      }
    }

    // Reportar erros não tratados
    const handleError = (event: ErrorEvent) => {
      logger.error("Erro não tratado", {
        component: "GlobalErrorHandler",
        data: {
          message: event.message,
          filename: event.filename,
          lineno: event.lineno,
          colno: event.colno,
        },
      });
    };

    window.addEventListener("error", handleError);

    // Cleanup
    return () => {
      window.removeEventListener("error", handleError);
    };
  }, []);

  return null;
}
