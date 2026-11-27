import type { NextRequest } from "next/server";
import { getClientIp as resolveClientIpKey } from "@/lib/security/client-ip";

/**
 * Rate limit em memória, por processo — mesmo padrão já usado em
 * contato/agendamento (Maps locais por rota); centralizado aqui para o novo
 * uso em login (BUG-007) não duplicar a lógica pela quarta vez. Não é
 * distribuído entre instâncias (RISK-001 da auditoria) — a Fase 6 (Valkey,
 * docs/reliability/REDIS.md) leva isto para fora do processo.
 *
 * SEC-004: a memória tem teto. Chaves com a janela vencida são podadas, e
 * acima de MAX_KEYS saem as mais antigas — antes o Map só crescia (uma chave
 * por IP forjado).
 */
type Bucket = { windowMs: number; hits: number[] };
const buckets = new Map<string, Bucket>();

export const RATE_LIMIT_MAX_KEYS = 50_000;
const PRUNE_EVERY = 1_000;
let callsSincePrune = 0;

function prune(now: number): void {
  for (const [key, bucket] of buckets) {
    const last = bucket.hits[bucket.hits.length - 1] ?? 0;
    if (now - last >= bucket.windowMs) buckets.delete(key);
  }
  // Ainda acima do teto: sai quem foi atualizado há mais tempo (a ordem do
  // Map é a da última gravação — ver `isRateLimited`).
  for (const key of buckets.keys()) {
    if (buckets.size <= RATE_LIMIT_MAX_KEYS) break;
    buckets.delete(key);
  }
}

/** true se `key` já excedeu `max` ocorrências na janela `windowMs`. Cada
 * chamada registra uma nova ocorrência (mesmo padrão das rotas existentes:
 * checar e contar é a mesma operação). */
export function isRateLimited(
  key: string,
  windowMs: number,
  max: number,
): boolean {
  const now = Date.now();
  const previous = buckets.get(key);
  const hits = (previous?.hits ?? []).filter((t) => now - t < windowMs);
  hits.push(now);
  // delete + set: a chave vai para o fim da ordem (a mais recente).
  buckets.delete(key);
  buckets.set(key, { windowMs, hits });

  callsSincePrune += 1;
  if (callsSincePrune >= PRUNE_EVERY || buckets.size > RATE_LIMIT_MAX_KEYS) {
    callsSincePrune = 0;
    prune(now);
  }
  return hits.length > max;
}

/** SEC-004: IP do cliente segundo o contrato com o proxy
 * (`LEGISPRO_TRUSTED_PROXY`) — ver `src/lib/security/client-ip.ts`. */
export function getClientIp(request: NextRequest): string {
  return resolveClientIpKey(request);
}

/** Só testes. */
export function rateLimitKeyCountForTests(): number {
  return buckets.size;
}

/** Só testes. */
export function resetRateLimitForTests(): void {
  buckets.clear();
  callsSincePrune = 0;
}
