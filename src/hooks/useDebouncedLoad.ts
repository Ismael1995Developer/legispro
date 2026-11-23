"use client";

import { useEffect } from "react";

/**
 * Carga com espera e cancelamento (Feature-046.2).
 *
 * As listas recarregavam 300 ms depois de cada mudança de filtro/busca, mas a
 * requisição anterior continuava viva: uma resposta lenta e velha podia chegar
 * depois e sobrescrever a nova (digita "Mar" e depois "Maria", e a tela fica
 * com o resultado de "Mar"). Aqui, cada mudança cancela a anterior
 * (`AbortController`) antes de agendar a próxima, e sair da tela cancela tudo.
 *
 * `load` recebe o `signal`: repasse ao `fetch` e não grave estado se
 * `signal.aborted`. Cancelamento nunca vira erro na tela.
 */
export function useDebouncedLoad(
  load: (signal: AbortSignal) => Promise<void>,
  delayMs = 300,
): void {
  useEffect(() => scheduleLoad(load, delayMs), [load, delayMs]);
}

/**
 * Agenda `load` para daqui a `delayMs` com um sinal próprio e devolve a
 * limpeza (cancela o agendamento e a requisição em andamento). Separado do
 * hook para ser testado sem React.
 */
export function scheduleLoad(
  load: (signal: AbortSignal) => Promise<void>,
  delayMs: number,
): () => void {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    load(controller.signal).catch((error: unknown) => {
      if (!isAbortError(error)) throw error;
    });
  }, delayMs);
  return () => {
    clearTimeout(timer);
    controller.abort();
  };
}

export function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: string }).name === "AbortError"
  );
}
