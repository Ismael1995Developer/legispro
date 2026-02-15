"use client";

import { useEffect } from "react";
import { logger } from "@/lib/logger";

export default function PerformanceMonitor() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;

    let lcpObserver: PerformanceObserver | null = null;
    let fidObserver: PerformanceObserver | null = null;
    let clsObserver: PerformanceObserver | null = null;
    let clsValue = 0;

    // Monitorar Web Vitals
    if ("PerformanceObserver" in window) {
      try {
        const supportedEntryTypes =
          PerformanceObserver.supportedEntryTypes || [];

        // LCP - Largest Contentful Paint
        if (supportedEntryTypes.includes("largest-contentful-paint")) {
          lcpObserver = new PerformanceObserver((list) => {
            const entries = list.getEntries();
            const lastEntry = entries[entries.length - 1] as
              | (PerformanceEntry & {
                  renderTime: number;
                  loadTime: number;
                })
              | undefined;

            if (!lastEntry) return;

            const lcp = lastEntry.renderTime || lastEntry.loadTime;
            if (!Number.isFinite(lcp)) return;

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
        }

        // FID - First Input Delay
        if (supportedEntryTypes.includes("first-input")) {
          fidObserver = new PerformanceObserver((list) => {
            const entries = list.getEntries();
            entries.forEach((entry) => {
              const fid =
                (
                  entry as PerformanceEntry & {
                    processingStart: number;
                    startTime: number;
                  }
                ).processingStart - entry.startTime;

              if (!Number.isFinite(fid)) return;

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
        }

        // CLS - Cumulative Layout Shift
        if (supportedEntryTypes.includes("layout-shift")) {
          clsObserver = new PerformanceObserver((list) => {
            const entries = list.getEntries();
            entries.forEach((entry) => {
              if (
                !(entry as PerformanceEntry & { hadRecentInput?: boolean })
                  .hadRecentInput
              ) {
                clsValue += (entry as PerformanceEntry & { value: number })
                  .value;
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
        }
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
      lcpObserver?.disconnect();
      fidObserver?.disconnect();
      clsObserver?.disconnect();
    };
  }, []);

  return null;
}
