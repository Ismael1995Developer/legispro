"use client";

import { useReportWebVitals } from "next/web-vitals";

const TRACKED = new Set(["LCP", "INP", "CLS"]);

/**
 * Web Vitals reais (Feature-046.9): LCP, INP e CLS de cada visita vão para
 * `POST /api/vitals` com `sendBeacon` (não atrasa a navegação nem o fechar da
 * aba). Nativo do Next, sem dependência nova. Sem dado pessoal: só o caminho
 * da página, o valor, a nota e o tipo de rede.
 */
export function WebVitalsReporter() {
  useReportWebVitals((metric) => {
    if (!TRACKED.has(metric.name) || !Number.isFinite(metric.value)) return;
    const connection = (
      navigator as Navigator & { connection?: { effectiveType?: string } }
    ).connection;
    const body = JSON.stringify({
      metrica: metric.name,
      valor: Math.round(
        metric.name === "CLS" ? metric.value * 1000 : metric.value,
      ),
      nota: metric.rating,
      pagina: window.location.pathname,
      rede: connection?.effectiveType,
    });
    if (navigator.sendBeacon?.("/api/vitals", body)) return;
    void fetch("/api/vitals", { method: "POST", body, keepalive: true }).catch(
      () => {},
    );
  });
  return null;
}
