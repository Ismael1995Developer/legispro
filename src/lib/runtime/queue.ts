/**
 * Fila IN-PROCESS de concorrência limitada (OSS-A5), sobre p-queue@9.3.3.
 * Uso pretendido: e-mails, sincronizações, processamento de documentos,
 * chamadas a APIs externas — qualquer coisa que precise de um limite de
 * "quantas ao mesmo tempo", não de garantia de entrega.
 *
 * ATENÇÃO — limitação que precisa ser sempre respeitada por quem usar:
 *   - Fila EM MEMÓRIA. Reinício do processo (deploy, crash, restart do
 *     container) PERDE qualquer item ainda na fila — não é fila persistente
 *     (Redis/SQS/etc.), nem tem retry embutido nem dead-letter queue.
 *   - NUNCA usar para operações financeiras críticas nem qualquer coisa que
 *     exija garantia de que "vai acontecer eventualmente" mesmo se o
 *     processo cair no meio.
 *   - Se `p-queue` não for suficiente para um caso de uso futuro (precisa
 *     sobreviver a restart, precisa de múltiplos workers), isso é sinal de
 *     que o caso de uso precisa de fila persistente de verdade, não deste
 *     utilitário.
 */
import PQueue from "p-queue";

export interface CreateQueueOptions {
  /** Máximo de operações rodando ao mesmo tempo. */
  concurrency: number;
  /** Tempo máximo (ms) que uma operação pode rodar antes de ser considerada travada. */
  timeoutMs?: number;
}

/**
 * Cria uma fila com limite de concorrência explícito. `queue.add(fn)`
 * enfileira `fn` e devolve uma Promise que resolve/rejeita com o resultado
 * de `fn` — a fila não engole erros, quem chamou `add()` continua
 * responsável por tratar a rejeição.
 */
export function createQueue(options: CreateQueueOptions): PQueue {
  // p-queue@9: quando `timeout` está definido, uma operação que estoura
  // sempre rejeita com TimeoutError (não é mais opt-in via
  // `throwOnTimeout` — removido nesta major).
  return new PQueue({
    concurrency: options.concurrency,
    timeout: options.timeoutMs,
  });
}
