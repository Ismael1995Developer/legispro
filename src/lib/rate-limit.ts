import type { NextRequest } from "next/server";

/**
 * Rate limit em memória, por processo — mesmo padrão já usado em
 * contato/agendamento (Maps locais por rota); centralizado aqui para o novo
 * uso em login (BUG-007) não duplicar a lógica pela quarta vez. Não é
 * distribuído entre instâncias (RISK-001 da auditoria) — fora de escopo
 * corrigir isso agora, é o mesmo limite que as rotas existentes já aceitam.
 */
const buckets = new Map<string, number[]>();

/** true se `key` já excedeu `max` ocorrências na janela `windowMs`. Cada
 * chamada registra uma nova ocorrência (mesmo padrão das rotas existentes:
 * checar e contar é a mesma operação). */
export function isRateLimited(
  key: string,
  windowMs: number,
  max: number,
): boolean {
  const now = Date.now();
  const recent = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  recent.push(now);
  buckets.set(key, recent);
  return recent.length > max;
}

/** Mesmo helper de IP já usado em contato/agendamento. */
export function getClientIp(request: NextRequest): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim() || "unknown";
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}
