/**
 * Escopo → filtro Prisma (Épico 41: o backend filtra na consulta, nunca
 * busca tudo para esconder no frontend depois). Cada recurso tem seu próprio
 * "dono" — não existe um filtro genérico universal.
 *
 * Implementado de ponta a ponta para o cluster Processos (`processes` +
 * `deadlines` + `hearings`, Rodada 6a) — os outros recursos permanecem sob
 * os guards antigos (`requireStaff`/`requireAdmin`, ampliados em auth.ts)
 * até serem migrados individualmente numa próxima rodada.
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

/** `undefined` = sem filtro adicional (ALL). */
export function deadlineScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.DeadlineWhereInput | undefined {
  switch (scope) {
    case "ALL":
      return undefined;
    case "DEPARTMENT":
      return { responsibleId: { in: ctx.departmentPeerIds } };
    case "ASSIGNED":
    case "SELF":
      return { responsibleId: ctx.userId };
    default:
      return { responsibleId: ctx.userId };
  }
}

/** `undefined` = sem filtro adicional (ALL). */
export function hearingScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.HearingWhereInput | undefined {
  switch (scope) {
    case "ALL":
      return undefined;
    case "DEPARTMENT":
      return { responsibleId: { in: ctx.departmentPeerIds } };
    case "ASSIGNED":
    case "SELF":
      return { responsibleId: ctx.userId };
    default:
      return { responsibleId: ctx.userId };
  }
}

/**
 * Versão "ponto único" da mesma regra de `processScopeWhere`/
 * `deadlineScopeWhere`/`hearingScopeWhere` — usada em rotas de registro
 * único (GET/PATCH/DELETE por id) depois de já ter buscado o registro, em
 * vez de montar um `where` pra buscar de novo. `ownerId` nulo (registro sem
 * responsável) nunca satisfaz escopo não-ALL — nega por padrão.
 */
export function isOwnerInScope(
  scope: PermissionScope,
  ownerId: number | null,
  ctx: ScopeContext,
): boolean {
  switch (scope) {
    case "ALL":
      return true;
    case "DEPARTMENT":
      return ownerId !== null && ctx.departmentPeerIds.includes(ownerId);
    case "ASSIGNED":
    case "SELF":
      return ownerId === ctx.userId;
    default:
      return ownerId === ctx.userId;
  }
}
