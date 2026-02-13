"use client";

import { useEffect } from "react";

export default function AccessibilityAudit() {
  useEffect(() => {
    // Só executar em desenvolvimento
    if (process.env.NODE_ENV !== "development") return;

    // Carregar axe-core apenas após o load completo para evitar bloqueio
    const runAxeAudit = async () => {
      try {
        // Aguardar load completo antes de carregar axe-core
        if (document.readyState !== "complete") {
          window.addEventListener(
            "load",
            async () => {
              // Delay adicional para não bloquear renderização
              await new Promise((resolve) => setTimeout(resolve, 2000));
              const axe = await import("@axe-core/react");
              const React = await import("react");
              axe.default(React.default, 1000, 1000);
            },
            { once: true },
          );
        } else {
          // Se já carregou, aguardar um pouco antes de executar
          await new Promise((resolve) => setTimeout(resolve, 2000));
          const axe = await import("@axe-core/react");
          const React = await import("react");
          axe.default(React.default, 1000, 1000);
        }
      } catch {
        // Silenciar erro em produção
      }
    };

    runAxeAudit();
  }, []);

  return null;
}
