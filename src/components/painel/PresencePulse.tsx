"use client";

import { useEffect } from "react";

const EVERY_MS = 60_000;

/** Avisa o servidor que esta sessão está no painel. Não mostra nada. */
export default function PresencePulse() {
  useEffect(() => {
    let stopped = false;
    async function ping() {
      if (stopped || document.visibilityState === "hidden") return;
      try {
        await fetch("/api/painel/presenca", {
          method: "POST",
          cache: "no-store",
        });
      } catch {
        // O próximo pulso tenta de novo. A contagem some sozinha.
      }
    }
    void ping();
    const timer = window.setInterval(() => void ping(), EVERY_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void ping();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return null;
}
