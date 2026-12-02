/**
 * Escopo → filtro Prisma (Épico 41: o backend filtra na consulta, nunca
 * busca tudo para esconder no frontend depois). Cada recurso tem seu próprio
 * "dono" — não existe um filtro genérico universal.
 *
 * Implementado para os recursos que têm um campo de responsável/atribuído
 * REAL no schema: `processes`/`deadlines`/`hearings` (Rodada 6a),
 * `crm` (Lead.assignedToId), `reminders` (EntityReminder.assignedUserId),
 * `contracts` (Contract.responsibleLawyerId), `actions`
 * (LegalAction.responsibleId), `agenda` (AgendaEvent.responsibleId),
 * `appointments` (Booking.lawyerId) — Rodada RBAC AÇÃO+ESCOPO — e agora
 * `clients`/`attendances` (Client.responsibleLawyerId/
 * Attendance.responsibleLawyerId, adicionados na Fase 1.1 do LegisPro,
 * conectados ao RBAC nesta Fase 1.2 — fecha a pendência registrada acima).
 *
 * A5.1A:
 * - SUBORDINATES ("minha equipe"): o próprio usuário e quem está abaixo dele
 *   na hierarquia (`User.managerId`, só pessoas ativas do escritório). Vale
 *   para todo recurso escopado, pelo mesmo campo de dono.
 * - Clientes e processos têm departamento responsável. No escopo
 *   DEPARTMENT eles entram pelo dono (regra de sempre) OU pelo departamento
 *   — exceto quando o departamento veio do backfill sem vínculo
 *   (`departmentSource = PRINCIPAL`), para a migração não ampliar a
 *   visibilidade de ninguém.
 * - Sem a lista no contexto (rota antiga que monta o contexto à mão), o
 *   escopo cai para "só o próprio": nunca amplia.
 *
 * IMPORTANTE (Fase 1.2): filtro de escopo NUNCA substitui filtro de tenant —
 * sempre aplicado DEPOIS/JUNTO do `tenantId` da query
 * (docs/legispro/MULTITENANCY_SECURITY.md). Este arquivo continua sem saber
 * nada de tenant de propósito — é o chamador (rota/repository) que combina
 * `{ tenantId, ...scopeWhere }`. Os filtros que combinam condições usam a
 * chave `AND`, para um `where.OR` de busca do chamador não apagar o escopo.
 */

import type { Prisma } from "@prisma/client";
import type { PermissionScope } from "./catalog";

export interface ScopeContext {
  userId: number;
  /** Pessoas que dividem algum departamento com o usuário (inclui ele). */
  departmentPeerIds: number[];
  /** A5.1A: departamentos do usuário (principal e adicionais). */
  departmentIds?: number[];
  /** A5.1A: o usuário e seus subordinados ativos no escritório. */
  subordinateIds?: number[];
}

type OwnerMatch = undefined | number | { in: number[] };

/** Valor do campo de dono para o escopo; `undefined` = sem filtro (ALL). */
function ownerMatch(scope: PermissionScope, ctx: ScopeContext): OwnerMatch {
  switch (scope) {
    case "ALL":
      return undefined;
    case "DEPARTMENT":
      return { in: ctx.departmentPeerIds };
    case "SUBORDINATES":
      return {
        in: ctx.subordinateIds?.length ? ctx.subordinateIds : [ctx.userId],
      };
    case "ASSIGNED":
    case "SELF":
      return ctx.userId;
    default:
      return ctx.userId;
  }
}

function byOwner<W>(field: string, scope: PermissionScope, ctx: ScopeContext) {
  const match = ownerMatch(scope, ctx);
  return match === undefined ? undefined : ({ [field]: match } as W);
}

/** Departamento que abre o escopo DEPARTMENT (definido por pessoa ou herdado
 * do responsável — nunca o de backfill sem vínculo). */
const DEPARTMENT_GRANTS = { not: "PRINCIPAL" } as const;

/** `undefined` = sem filtro adicional (ALL). */
export function processScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.ProcessWhereInput | undefined {
  if (scope === "DEPARTMENT") {
    return {
      AND: [
        {
          OR: [
            { responsibleLawyerId: { in: ctx.departmentPeerIds } },
            {
              departmentId: { in: ctx.departmentIds ?? [] },
              departmentSource: DEPARTMENT_GRANTS,
            },
          ],
        },
      ],
    };
  }
  return byOwner("responsibleLawyerId", scope, ctx);
}

/** `undefined` = sem filtro adicional (ALL). */
export function deadlineScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.DeadlineWhereInput | undefined {
  return byOwner("responsibleId", scope, ctx);
}

/** `undefined` = sem filtro adicional (ALL). */
export function hearingScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.HearingWhereInput | undefined {
  return byOwner("responsibleId", scope, ctx);
}

/** `undefined` = sem filtro adicional (ALL). */
export function clientScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.ClientWhereInput | undefined {
  if (scope === "DEPARTMENT") {
    return {
      AND: [
        {
          OR: [
            { responsibleLawyerId: { in: ctx.departmentPeerIds } },
            {
              departmentId: { in: ctx.departmentIds ?? [] },
              departmentSource: DEPARTMENT_GRANTS,
            },
          ],
        },
      ],
    };
  }
  return byOwner("responsibleLawyerId", scope, ctx);
}

/** `undefined` = sem filtro adicional (ALL). */
export function attendanceScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.AttendanceWhereInput | undefined {
  return byOwner("responsibleLawyerId", scope, ctx);
}

/** `undefined` = sem filtro adicional (ALL). */
export function leadScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.LeadWhereInput | undefined {
  return byOwner("assignedToId", scope, ctx);
}

/** `undefined` = sem filtro adicional (ALL). */
export function entityReminderScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.EntityReminderWhereInput | undefined {
  return byOwner("assignedUserId", scope, ctx);
}

/** `undefined` = sem filtro adicional (ALL). `Agreement.responsibleId` já
 * era usado como filtro manual em `AgreementFilters` antes desta rodada —
 * este é o mesmo campo, agora também usado pelo RBAC de escopo. */
export function agreementScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.AgreementWhereInput | undefined {
  return byOwner("responsibleId", scope, ctx);
}

/** `undefined` = sem filtro adicional (ALL). */
export function contractScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.ContractWhereInput | undefined {
  return byOwner("responsibleLawyerId", scope, ctx);
}

/** `undefined` = sem filtro adicional (ALL). */
export function legalActionScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.LegalActionWhereInput | undefined {
  return byOwner("responsibleId", scope, ctx);
}

/** `undefined` = sem filtro adicional (ALL). */
export function agendaEventScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.AgendaEventWhereInput | undefined {
  return byOwner("responsibleId", scope, ctx);
}

/** `undefined` = sem filtro adicional (ALL). Booking não tem `@relation`
 * declarada para `lawyerId` (é snapshot desacoplado, de propósito — ver
 * schema.prisma) mas o campo existe e funciona normalmente num `where`. */
export function bookingScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.BookingWhereInput | undefined {
  return byOwner("lawyerId", scope, ctx);
}

/**
 * `undefined` = sem filtro adicional (ALL). Documentos HERDAM o escopo do
 * Processo pai (Rodada RBAC AÇÃO+ESCOPO — "documents:VIEW + acesso ao
 * processo correspondente", não um campo de dono próprio). Documentos sem
 * `process` vinculado (só `clientId`, ou nenhum dos dois) não têm dono
 * herdável — o filtro de relação nega por padrão para escopo não-ALL,
 * mesma regra usada em `isOwnerInScope` com `ownerId: null`. Consequência
 * conhecida e documentada, não um efeito colateral escondido.
 */
export function documentScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.GeneratedDocumentWhereInput | undefined {
  const process = processScopeWhere(scope, ctx);
  return process === undefined ? undefined : { process };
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
  const match = ownerMatch(scope, ctx);
  if (match === undefined) return true;
  if (ownerId === null) return false;
  return typeof match === "number"
    ? ownerId === match
    : match.in.includes(ownerId);
}

/** Cliente ou processo: dono + departamento responsável (A5.1A). */
export interface ResponsibilityRecord {
  responsibleLawyerId: number | null;
  departmentId?: number | null;
  departmentSource?: string | null;
}

/** Ponto único de `processScopeWhere`/`clientScopeWhere`. */
export function isRecordInScope(
  scope: PermissionScope,
  record: ResponsibilityRecord,
  ctx: ScopeContext,
): boolean {
  if (isOwnerInScope(scope, record.responsibleLawyerId, ctx)) return true;
  return (
    scope === "DEPARTMENT" &&
    record.departmentId != null &&
    record.departmentSource != null &&
    record.departmentSource !== "PRINCIPAL" &&
    (ctx.departmentIds ?? []).includes(record.departmentId)
  );
}

/* ---------------- A5.1B: comunicações e sugestões distribuídas -------------- */

/** Comunicação/sugestão para o ponto único de escopo. */
export interface RoutedRecord {
  processId: number | null;
  /** Processo vinculado (responsável e departamento), quando há. */
  process?: ResponsibilityRecord | null;
  routing: string | null;
  departmentId: number | null;
  responsibleUserId: number | null;
}

/** Distribuição que abre escopo (REVISAO e nulo: só quem vê tudo). */
const OPEN_ROUTING = ["OAB", "MANUAL"];

function routedOr(scope: PermissionScope, ctx: ScopeContext) {
  const owner = ownerMatch(scope, ctx);
  const or: Record<string, unknown>[] = [
    // Ligada a processo: vale o escopo do PROCESSO (a distribuição nunca
    // abre um processo protegido).
    { processId: { not: null }, process: processScopeWhere(scope, ctx) ?? {} },
  ];
  if (owner !== undefined) {
    or.push({
      processId: null,
      routing: { in: OPEN_ROUTING },
      responsibleUserId: owner,
    });
  }
  if (scope === "DEPARTMENT") {
    or.push({
      processId: null,
      routing: { in: OPEN_ROUTING },
      departmentId: { in: ctx.departmentIds ?? [] },
    });
  }
  return { AND: [{ OR: or }] };
}

/** Caixa de publicações. `undefined` = sem filtro adicional (ALL). */
export function publicationScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.CourtPublicationWhereInput | undefined {
  if (scope === "ALL") return undefined;
  return routedOr(scope, ctx) as Prisma.CourtPublicationWhereInput;
}

/** "Processos identificados". `undefined` = sem filtro adicional (ALL). */
export function discoveryScopeWhere(
  scope: PermissionScope,
  ctx: ScopeContext,
): Prisma.ProcessDiscoveryWhereInput | undefined {
  if (scope === "ALL") return undefined;
  return routedOr(scope, ctx) as Prisma.ProcessDiscoveryWhereInput;
}

/** Ponto único de `publicationScopeWhere`/`discoveryScopeWhere`. */
export function isRoutedInScope(
  scope: PermissionScope,
  record: RoutedRecord,
  ctx: ScopeContext,
): boolean {
  if (scope === "ALL") return true;
  if (record.processId !== null) {
    return !!record.process && isRecordInScope(scope, record.process, ctx);
  }
  if (!record.routing || !OPEN_ROUTING.includes(record.routing)) return false;
  if (
    record.responsibleUserId !== null &&
    isOwnerInScope(scope, record.responsibleUserId, ctx)
  ) {
    return true;
  }
  return (
    scope === "DEPARTMENT" &&
    record.departmentId !== null &&
    (ctx.departmentIds ?? []).includes(record.departmentId)
  );
}
