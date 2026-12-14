/**
 * Agentes de IA do escritório: contas `User.kind = AI`. Regras em
 * docs/legispro/AGENTES-IA.md.
 *
 * - Um escritório só, sem cargo, sem papel privilegiado e sem login; o banco
 *   garante o mesmo por trigger.
 * - Só um ADMINISTRADOR do escritório cria, edita ou muda o status:
 *   `users:MANAGE` não basta, porque quem só tem essa permissão poderia dar ao
 *   agente um acesso que ele mesmo não tem.
 * - Nasce suspenso e sem permissão. Revogar é definitivo.
 * - Cada mudança grava a auditoria na MESMA transação, com o escritório.
 *
 * Nada aqui emite ou aceita credencial: agente ainda não autentica.
 */
import type { Prisma } from "@prisma/client";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { hashPassword } from "@/lib/auth";
import { aiAgentLimit, hasFeature } from "@/lib/modules/entitlements";
import {
  assertAgentSeat,
  countAgentSeats,
  lockTenantQuota,
} from "@/lib/modules/quotas";
import {
  AGENT_KIND,
  isAgentGrantAllowed,
} from "@/lib/permissions/agent-policy";
import { permissionKey } from "@/lib/permissions/catalog";
import {
  membershipRbacData,
  mirrorLegacyUserRbac,
  syncMembershipRbac,
} from "@/lib/permissions/membership-rbac";
import {
  UserRepositoryError,
  lockUserMemberships,
  syncUserPermissionOverrides,
} from "./repository";
import type { AgentCapabilityDTO } from "./types";
import type { AgentInput, AgentStatusAction } from "./validation";

type Tx = Prisma.TransactionClient;

/** Quem age, no escritório ativo da sessão. */
export interface AgentActor {
  id: number;
  role: string;
}

const NOT_FOUND = "Agente de IA não encontrado.";

function assertOfficeAdmin(actor: AgentActor): void {
  if (actor.role !== "ADMIN") {
    throw new UserRepositoryError(
      "Somente um administrador do escritório pode gerenciar agentes de IA.",
      403,
    );
  }
}

async function assertAiConnect(tx: Tx, tenantId: string): Promise<void> {
  const tenant = await tx.tenant.findUnique({
    where: { id: tenantId },
    select: { entitlements: true },
  });
  if (!hasFeature(tenant?.entitlements, "ai_connect")) {
    throw new UserRepositoryError(
      "Agentes de IA não estão incluídos no plano deste escritório.",
      403,
    );
  }
}

/**
 * Departamentos deste escritório. Departamento desativado só passa se o
 * agente já o tinha, para não travar outra edição.
 */
async function assertAgentDepartments(
  tx: Tx,
  tenantId: string,
  departmentIds: number[],
  current: number[] = [],
): Promise<void> {
  const found = await tx.department.findMany({
    where: { id: { in: departmentIds }, tenantId },
    select: { id: true, isActive: true },
  });
  const valid = found.filter((d) => d.isActive || current.includes(d.id));
  if (valid.length !== departmentIds.length) {
    throw new UserRepositoryError("Departamento não encontrado.", 400);
  }
}

/** O agente DESTE escritório, com a trava por pessoa já tomada. */
async function loadAgent(tx: Tx, tenantId: string, id: number) {
  await lockUserMemberships(tx, id);
  const row = await tx.tenantMembership.findFirst({
    where: { userId: id, tenantId, active: true, user: { kind: AGENT_KIND } },
    select: {
      id: true,
      primaryDepartmentId: true,
      user: {
        select: {
          name: true,
          status: true,
          adminNotes: true,
          additionalDepartments: {
            where: { department: { tenantId } },
            select: { departmentId: true },
            orderBy: { departmentId: "asc" },
          },
        },
      },
      permissionOverrides: {
        where: { effect: "ALLOW" },
        select: {
          scope: true,
          permission: { select: { resource: true, action: true } },
        },
      },
    },
  });
  if (!row) throw new UserRepositoryError(NOT_FOUND, 404);
  return {
    membershipId: row.id,
    name: row.user.name,
    status: row.user.status,
    adminNotes: row.user.adminNotes,
    departmentIds: [
      ...new Set([
        ...(row.primaryDepartmentId ? [row.primaryDepartmentId] : []),
        ...row.user.additionalDepartments.map((d) => d.departmentId),
      ]),
    ],
    permissions: row.permissionOverrides
      .map((o) => grantText({ ...o.permission, scope: o.scope }))
      .sort(),
  };
}

function grantText(g: {
  resource: string;
  action: string;
  scope: string | null;
}): string {
  return `${permissionKey(g.resource, g.action)}:${g.scope ?? "-"}`;
}

/** Retrato para a auditoria: sem o texto das observações. */
function snapshot(input: AgentInput) {
  return {
    name: input.name,
    departmentIds: input.departmentIds,
    permissions: input.permissions.map(grantText).sort(),
  };
}

/** Departamentos e permissões do agente: o estado pedido substitui o atual. */
async function writeAccess(
  tx: Tx,
  tenantId: string,
  userId: number,
  membershipId: string,
  input: AgentInput,
  actorId: number,
): Promise<void> {
  // A borda já validou; aqui vale para qualquer chamador.
  if (
    !input.permissions.every((g) =>
      isAgentGrantAllowed(g.resource, g.action, g.scope),
    )
  ) {
    throw new UserRepositoryError(
      "Permissão não permitida para agente de IA.",
      400,
    );
  }
  await tx.userDepartment.deleteMany({
    where: { userId, department: { tenantId } },
  });
  const additional = input.departmentIds.slice(1);
  if (additional.length > 0) {
    await tx.userDepartment.createMany({
      data: additional.map((departmentId) => ({ userId, departmentId })),
    });
  }
  // `syncUserPermissionOverrides` não faz nada com lista vazia; para agente,
  // lista vazia significa "nenhuma permissão".
  await tx.userPermissionOverride.deleteMany({ where: { membershipId } });
  await syncUserPermissionOverrides(
    userId,
    null,
    input.permissions.map((g) => ({ ...g, granted: true })),
    actorId,
    tx,
    membershipId,
  );
}

export async function agentCapability(
  tenantId: string,
  role: string,
): Promise<AgentCapabilityDTO> {
  const [tenant, used] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { entitlements: true },
    }),
    countAgentSeats(tenantId),
  ]);
  return {
    enabled: hasFeature(tenant?.entitlements, "ai_connect"),
    canManage: role === "ADMIN",
    limit: aiAgentLimit(tenant?.entitlements),
    used,
  };
}

export async function createAgent(
  input: AgentInput,
  actor: AgentActor,
  tenantId: string,
): Promise<{ userId: number }> {
  assertOfficeAdmin(actor);
  // A coluna exige e-mail e senha. O e-mail é técnico (`.invalid` não recebe
  // mensagem) e a senha é o hash de um segredo que ninguém conhece.
  const email = `agente-${crypto.randomUUID()}@agentes.invalid`;
  const passwordHash = await hashPassword(
    crypto.randomBytes(32).toString("base64url"),
  );

  const userId = await prisma.$transaction(async (tx) => {
    await lockTenantQuota(tx, tenantId, "aiAgents");
    await assertAiConnect(tx, tenantId);
    await assertAgentSeat(tenantId, tx);
    await assertAgentDepartments(tx, tenantId, input.departmentIds);
    const user = await tx.user.create({
      data: {
        kind: AGENT_KIND,
        name: input.name,
        email,
        passwordHash,
        role: "AUTHOR",
        active: false,
        status: "SUSPENDED",
        bookable: false,
        adminNotes: input.adminNotes ?? null,
        primaryDepartmentId: input.departmentIds[0],
      },
      select: { id: true },
    });
    const membership = await tx.tenantMembership.create({
      data: {
        tenantId,
        userId: user.id,
        role: "member",
        active: true,
        ...membershipRbacData({
          roleId: null,
          legacyRole: "AUTHOR",
          primaryDepartmentId: input.departmentIds[0],
          managerUserId: null,
        }),
      },
      select: { id: true },
    });
    await writeAccess(tx, tenantId, user.id, membership.id, input, actor.id);
    await recordAudit(
      {
        actorId: actor.id,
        tenantId,
        action: "AGENT_CREATED",
        entityType: "User",
        entityId: user.id,
        changes: { after: { ...snapshot(input), status: "SUSPENDED" } },
      },
      tx,
    );
    return user.id;
  });
  return { userId };
}

export async function updateAgent(
  id: number,
  input: AgentInput,
  actor: AgentActor,
  tenantId: string,
): Promise<void> {
  assertOfficeAdmin(actor);
  await prisma.$transaction(async (tx) => {
    const current = await loadAgent(tx, tenantId, id);
    if (current.status === "INACTIVE") {
      throw new UserRepositoryError(
        "Este agente foi revogado e não pode mais ser alterado.",
        409,
      );
    }
    await assertAgentDepartments(
      tx,
      tenantId,
      input.departmentIds,
      current.departmentIds,
    );
    await tx.user.update({
      where: { id },
      data: { name: input.name, adminNotes: input.adminNotes ?? null },
    });
    const membershipId = await syncMembershipRbac(tx, tenantId, id, {
      roleId: null,
      legacyRole: "AUTHOR",
      primaryDepartmentId: input.departmentIds[0],
      managerUserId: null,
    });
    await writeAccess(tx, tenantId, id, membershipId, input, actor.id);
    await mirrorLegacyUserRbac(tx, id);
    await recordAudit(
      {
        actorId: actor.id,
        tenantId,
        action: "AGENT_UPDATED",
        entityType: "User",
        entityId: id,
        changes: {
          before: {
            name: current.name,
            departmentIds: current.departmentIds,
            permissions: current.permissions,
          },
          after: snapshot(input),
          notesChanged:
            (current.adminNotes ?? null) !== (input.adminNotes ?? null),
        },
      },
      tx,
    );
  });
}

const TRANSITIONS: Record<AgentStatusAction, { to: string; audit: string }> = {
  activate: { to: "ACTIVE", audit: "AGENT_ACTIVATED" },
  suspend: { to: "SUSPENDED", audit: "AGENT_SUSPENDED" },
  revoke: { to: "INACTIVE", audit: "AGENT_REVOKED" },
};

/**
 * Ativa, suspende ou revoga. Repetir a ação no mesmo status não grava nem
 * audita de novo. Ativar exige `ai_connect`; suspender e revogar, não: tirar
 * acesso nunca depende do plano.
 */
export async function setAgentStatus(
  id: number,
  action: AgentStatusAction,
  actor: AgentActor,
  tenantId: string,
): Promise<{ status: string }> {
  assertOfficeAdmin(actor);
  const { to, audit } = TRANSITIONS[action];
  return prisma.$transaction(async (tx) => {
    const current = await loadAgent(tx, tenantId, id);
    if (current.status === to) return { status: to };
    if (current.status === "INACTIVE") {
      throw new UserRepositoryError(
        "Este agente foi revogado. A revogação é definitiva: crie outro agente.",
        409,
      );
    }
    if (action === "activate") await assertAiConnect(tx, tenantId);
    const now = new Date();
    await tx.user.update({
      where: { id },
      data: {
        status: to,
        active: to === "ACTIVE",
        ...(to === "ACTIVE" ? {} : { sessionsInvalidatedAt: now }),
      },
    });
    // Nada emite chave hoje; se existir alguma, revogar o agente a encerra.
    if (action === "revoke") {
      await tx.userApiKey.updateMany({
        where: { userId: id, tenantId, revokedAt: null },
        data: { revokedAt: now, revokedById: actor.id },
      });
    }
    await recordAudit(
      {
        actorId: actor.id,
        tenantId,
        action: audit,
        entityType: "User",
        entityId: id,
        changes: {
          name: current.name,
          before: { status: current.status },
          after: { status: to },
        },
      },
      tx,
    );
    return { status: to };
  });
}
