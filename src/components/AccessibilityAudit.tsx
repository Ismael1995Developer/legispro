"use client";

import { useEffect } from "react";

export default function AccessibilityAudit() {
  useEffect(() => {
    // Só executar em desenvolvimento
    if (process.env.NODE_ENV !== "development") return;

    // DESABILITADO: axe-core causa violações de setTimeout mesmo com otimizações
    // O axe-core usa internamente requestIdleCallback polyfill que causa violações
    // Para produção, essas violações não aparecem pois o componente não é renderizado
    // Em desenvolvimento, podemos desabilitar completamente ou usar apenas quando necessário

    // Opção: Desabilitar completamente para evitar violações
    // Se precisar usar, ativar manualmente via console ou flag de ambiente
    return;

    // Código comentado - manter para referência futura se necessário
    /*
    const runAxeAudit = async () => {
      try {
        // Aguardar 5 segundos após load para garantir que não interfere com performance
        await new Promise((resolve) => setTimeout(resolve, 5000));
        
        const loadAxe = async () => {
          // Usar RAF duplo ao invés de requestIdleCallback para evitar timeout violations
          requestAnimationFrame(() => {
            requestAnimationFrame(async () => {
              const axe = await import("@axe-core/react");
              const React = await import("react");
              // Reduzir timeout do axe-core para evitar violações (200ms ao invés de 1000ms)
              axe.default(React.default, 1000, 200);
            });
          });
        };

        // Aguardar load completo antes de carregar axe-core
        if (document.readyState !== "complete") {
          window.addEventListener("load", loadAxe, { once: true });
        } else {
          loadAxe();
        }
      } catch {
        // Silenciar erro em produção
      }
    };

    runAxeAudit();
    */
  }, []);

  return null;
}
