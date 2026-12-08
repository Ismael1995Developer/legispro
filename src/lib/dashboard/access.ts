/**
 * A5.1B — o que cada pessoa pode ver no Dashboard.
 *
 * `dashboard:VIEW` abre a página, mas cada número e cada lista segue a
 * permissão e o escopo do próprio recurso (clientes, processos, prazos...).
 * Sem a permissão do recurso, o item vem zerado ou vazio. Prazos e
 * audiências também exigem o escopo do PROCESSO: a permissão de prazo nunca
 * mostra um processo protegido. O financeiro só aparece para quem vê o
 * financeiro inteiro (administrador ou `finance:VIEW` com escopo ALL).
 */

import type { Prisma } from "@prisma/client";
import { can } from "@/lib/permissions/engine";
import {
  actorPermissions,
  scopeContextFor,
  type TenantActor,
} from "@/lib/permissions/repository";
import type { PermissionScope } from "@/lib/permissions/catalog";
import {
  agendaEventScopeWhere,
  agreementScopeWhere,
  attendanceScopeWhere,
  bookingScopeWhere,
  clientScopeWhere,
  deadlineScopeWhere,
  entityReminderScopeWhere,
  hearingScopeWhere,
  leadScopeWhere,
  legalActionScopeWhere,
  processScopeWhere,
  type ScopeContext,
} from "@/lib/permissions/scope-filters";

const RESOURCES = [
  "clients",
  "processes",
  "deadlines",
  "hearings",
  "crm",
  "appointments",
  "attendances",
  "actions",
  "reminders",
  "agreements",
  "agenda",
  "finance",
] as const;
type Resource = (typeof RESOURCES)[number];

export interface Grant {
  scope: PermissionScope;
  ctx: ScopeContext;
}

export type DashboardAccess = Record<Resource, Grant | null>;

/** Acesso de quem vê tudo (administrador) — também o padrão dos testes
 * antigos que chamam `getDashboard` sem acesso. */
function allAccess(userId: number): DashboardAccess {
  const ctx: ScopeContext = { userId, departmentPeerIds: [] };
  const out = {} as DashboardAccess;
  for (const r of RESOURCES) out[r] = { scope: "ALL", ctx };
  return out;
}

export const FULL_ACCESS: DashboardAccess = allAccess(0);

export async function dashboardAccessFor(
  user: TenantActor,
): Promise<DashboardAccess> {
  if (user.tenantId && user.role === "ADMIN") return allAccess(user.id);
  const perms = await actorPermissions(user);
  const contexts = new Map<PermissionScope, ScopeContext>();
  const out = {} as DashboardAccess;
  for (const resource of RESOURCES) {
    const scope = can(perms, resource, "VIEW")?.scope ?? null;
    if (!scope) {
      out[resource] = null;
      continue;
    }
    if (!contexts.has(scope)) {
      contexts.set(scope, await scopeContextFor(user.id, scope, user.tenantId));
    }
    out[resource] = { scope, ctx: contexts.get(scope)! };
  }
  return out;
}

/** Vê o escritório inteiro em clientes, processos e financeiro (painel
 * executivo: números agregados e séries do escritório). */
export function seesWholeOffice(access: DashboardAccess): boolean {
  return (["clients", "processes", "finance"] as const).every(
    (r) => access[r]?.scope === "ALL",
  );
}

const and = <T>(base: T, extra: T | undefined): T =>
  extra === undefined ? base : ({ AND: [base, extra] } as T);

/** Filtros por recurso; `null` = sem acesso (item zerado ou vazio). */
export function dashboardWhere(access: DashboardAccess) {
  const g = access;
  const process = g.processes
    ? processScopeWhere(g.processes.scope, g.processes.ctx)
    : null;
  // Processo protegido nunca aparece por outro recurso.
  const withProcess = <T>(base: T): T | null =>
    process === null
      ? null
      : and(base, process === undefined ? undefined : ({ process } as T));
  return {
    client: (base: Prisma.ClientWhereInput) =>
      g.clients
        ? and(base, clientScopeWhere(g.clients.scope, g.clients.ctx))
        : null,
    process: (base: Prisma.ProcessWhereInput) =>
      process === null ? null : and(base, process),
    deadline: (base: Prisma.DeadlineWhereInput) =>
      g.deadlines
        ? withProcess(
            and(base, deadlineScopeWhere(g.deadlines.scope, g.deadlines.ctx)),
          )
        : null,
    hearing: (base: Prisma.HearingWhereInput) =>
      g.hearings
        ? withProcess(
            and(base, hearingScopeWhere(g.hearings.scope, g.hearings.ctx)),
          )
        : null,
    lead: (base: Prisma.LeadWhereInput) =>
      g.crm ? and(base, leadScopeWhere(g.crm.scope, g.crm.ctx)) : null,
    booking: (base: Prisma.BookingWhereInput) =>
      g.appointments
        ? and(base, bookingScopeWhere(g.appointments.scope, g.appointments.ctx))
        : null,
    attendance: (base: Prisma.AttendanceWhereInput) =>
      g.attendances
        ? and(
            base,
            attendanceScopeWhere(g.attendances.scope, g.attendances.ctx),
          )
        : null,
    action: (base: Prisma.LegalActionWhereInput) =>
      g.actions ? legalActionWhere(base, access) : null,
    reminder: (base: Prisma.EntityReminderWhereInput) =>
      g.reminders
        ? and(
            base,
            entityReminderScopeWhere(g.reminders.scope, g.reminders.ctx),
          )
        : null,
    agreement: (base: Prisma.AgreementWhereInput) =>
      g.agreements
        ? and(base, agreementScopeWhere(g.agreements.scope, g.agreements.ctx))
        : null,
    agenda: (base: Prisma.AgendaEventWhereInput) => {
      if (!g.agenda) return null;
      const own = and(
        base,
        agendaEventScopeWhere(g.agenda.scope, g.agenda.ctx),
      );
      // Evento ligado a processo só com o processo no escopo.
      if (process === undefined) return own;
      return and(own, {
        OR: [{ processId: null }, ...(process === null ? [] : [{ process }])],
      } as Prisma.AgendaEventWhereInput);
    },
    financeVisible: g.finance?.scope === "ALL",
  };
}

/**
 * A5.1B — ação ligada a processo: o escopo da AÇÃO e também o do PROCESSO.
 * Sem `processes:VIEW`, só ações sem processo.
 */
export function legalActionWhere(
  base: Prisma.LegalActionWhereInput,
  access: Pick<DashboardAccess, "actions" | "processes">,
): Prisma.LegalActionWhereInput {
  const own = access.actions
    ? legalActionScopeWhere(access.actions.scope, access.actions.ctx)
    : undefined;
  const process = access.processes
    ? processScopeWhere(access.processes.scope, access.processes.ctx)
    : null;
  const processCond: Prisma.LegalActionWhereInput | undefined =
    process === undefined
      ? undefined
      : {
          OR: [{ processId: null }, ...(process === null ? [] : [{ process }])],
        };
  // Sem restrição (ALL nos dois), devolve a base como está.
  const parts = [base, own, processCond].filter(
    (p): p is Prisma.LegalActionWhereInput =>
      p !== undefined && Object.keys(p).length > 0,
  );
  if (parts.length === 0) return {};
  return parts.length === 1 ? parts[0] : { AND: parts };
}
