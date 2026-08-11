/**
 * Escopo → filtro Prisma (Épico 41: o backend filtra na consulta, nunca
 * busca tudo para esconder no frontend depois). Cada recurso tem seu próprio
 * "dono" — não existe um filtro genérico universal.
 *
 * Implementado de ponta a ponta só para Processos (Épico 67 testa
 * exatamente este recurso) — os outros recursos permanecem sob os guards
 * antigos (`requireStaff`/`requireAdmin`, ampliados em auth.ts) até serem
 * migrados individualmente numa próxima rodada.
 */

import type { Prisma } from "@prisma/client";
import type { PermissionScope } from "./catalog";

export interface ScopeContext {
  userId: number;
  departmentPeerIds: number[];
}

/** `undefined` = sem filtro adicional (ALL). */
export function processScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.ProcessWhereInput | undefined {
  switch (scope) {
    case "ALL":
      return undefined;
    case "DEPARTMENT":
      return { responsibleLawyerId: { in: ctx.departmentPeerIds } };
    case "ASSIGNED":
    case "SELF":
      return { responsibleLawyerId: ctx.userId };
    default:
      return { responsibleLawyerId: ctx.userId };
  }
}
