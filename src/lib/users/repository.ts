/**
 * CRUD de Usuários — Épicos 02-05/33-38. Desativar (`status`) continua sendo
 * o caminho recomendado para quem tem histórico; `deleteUser()` faz a
 * exclusão física de verdade, com as guardas documentadas nela (a principal:
 * `Post.author` é Cascade, então excluir levaria os artigos junto).
 */
import type { Prisma } from "@prisma/client";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { hashPassword, verifyPassword } from "@/lib/auth";
import {
  assertUserSeat,
  lockTenantQuota,
  SEAT_FREE_USER_STATUSES,
} from "@/lib/modules/quotas";
import { getEffectivePermissions } from "@/lib/permissions/repository";
import { HUMAN_ONLY, isAgentKind } from "@/lib/permissions/agent-policy";
import { RESOURCE_CATALOG, permissionKey } from "@/lib/permissions/catalog";
import { resolvePermissionIds } from "@/lib/permissions/resolve";
import {
  deriveLegacyRole,
  membershipRbacData,
  mirrorLegacyUserRbac,
  syncMembershipRbac,
} from "@/lib/permissions/membership-rbac";
import { TERMINAL_ACTION_STAGE_KEYS } from "@/lib/acoes/constants";
import type { CreateUserInput, UpdateUserInput } from "./validation";
import {
  DEACTIVATE_FIRST_MESSAGE,
  DELETABLE_STATUSES,
  type PendingItemsSummary,
  type UserDetailDTO,
  type UserListItemDTO,
} from "./types";

export class UserRepositoryError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/**
 * Fase 1.2E (MT-4) — `User` não é TENANT DIRETO (vínculo é via
 * `TenantMembership`, para permitir — em tese — um usuário em mais de um
 * tenant). Sem esta checagem, um TenantAdmin com `users:MANAGE` conseguia
 * ver/editar/excluir/resetar senha/revogar sessões de QUALQUER usuário de
 * QUALQUER outro tenant só sabendo o `id` — o achado mais grave desta fase.
 * Nunca `findUnique({ id })` cru a partir daqui: sempre confirma a
 * membership ativa no tenant do admin ANTES de tocar no usuário-alvo.
 *
 * Tudo aqui é para PESSOA: senha, sessão, cargo, vínculo, exclusão e
 * transferência não existem para agente de IA, que é mantido só por
 * `./agents.ts`. Agente do próprio escritório: 409. De outro: 404, como
 * qualquer conta.
 */
async function assertUserInTenant(
  userId: number,
  tenantId: string,
): Promise<void> {
  const membership = await prisma.tenantMembership.findFirst({
    where: { userId, tenantId, active: true },
    select: { id: true, user: { select: { kind: true } } },
  });
  if (!membership) {
    throw new UserRepositoryError("Usuário não encontrado.", 404);
  }
  if (isAgentKind(membership.user.kind)) {
    throw new UserRepositoryError(
      "Esta ação não existe para agentes de IA. Use editar, suspender ou revogar.",
      409,
    );
  }
}

/**
 * SEC-013 — gestor e departamentos do usuário precisam ser deste escritório.
 * Antes, `managerId`/`primaryDepartmentId`/`additionalDepartmentIds` de
 * outro escritório eram gravados sem checagem (a FK só garante que o id
 * existe). Departamentos são listados na tela sempre por `tenantId`, então a
 * mesma regra vale aqui.
 */
export async function assertUserRelationsInTenant(
  tenantId: string,
  input: {
    managerId?: number | null;
    primaryDepartmentId?: number | null;
    additionalDepartmentIds?: number[];
  },
  /** Na edição: vínculos que o usuário JÁ tem não são revalidados, para que
   * um dado legado (departamento com `tenantId` nulo, DB-003) não impeça
   * salvar outras mudanças. Só o que muda precisa ser deste escritório. */
  unchanged: { managerId: number | null; departmentIds: number[] } = {
    managerId: null,
    departmentIds: [],
  },
): Promise<void> {
  if (input.managerId && input.managerId !== unchanged.managerId) {
    const manager = await prisma.tenantMembership.findFirst({
      where: {
        userId: input.managerId,
        tenantId,
        active: true,
        user: HUMAN_ONLY,
      },
      select: { id: true },
    });
    if (!manager) {
      throw new UserRepositoryError("Gestor não encontrado.", 400);
    }
  }
  const keep = new Set(unchanged.departmentIds);
  const departmentIds = [
    ...new Set(
      [
        input.primaryDepartmentId,
        ...(input.additionalDepartmentIds ?? []),
      ].filter((id): id is number => typeof id === "number" && !keep.has(id)),
    ),
  ];
  if (departmentIds.length > 0) {
    const found = await prisma.department.count({
      where: { id: { in: departmentIds }, tenantId },
    });
    if (found !== departmentIds.length) {
      throw new UserRepositoryError("Departamento não encontrado.", 400);
    }
  }
}

/**
 * Feature-031.1 — `users:MANAGE` não autoriza mexer em administrador nem criar
 * um. O cargo "Administrador" vira `role: ADMIN` (acesso total com escopo ALL);
 * sem esta trava, um gestor com `users:MANAGE` se dava o cargo, ou resetava a
 * senha do titular e entrava na conta dele.
 */
function assertActorCanManageRole(
  actorRole: string,
  targetRole: string | null | undefined,
): void {
  if (targetRole === "ADMIN" && actorRole !== "ADMIN") {
    throw new UserRepositoryError(
      "Somente um administrador pode gerenciar outro administrador.",
      403,
    );
  }
}

/**
 * PR 1B: papel legado do usuário-alvo NESTE escritório (vínculo). Usa o papel
 * GRAVADO, mesmo em vínculo restrito: para proteger um administrador, errar
 * para o lado de tratá-lo como administrador é o seguro.
 */
async function loadTargetRole(
  id: number,
  tenantId: string,
): Promise<string | null> {
  const row = await prisma.tenantMembership.findFirst({
    where: { userId: id, tenantId, active: true },
    select: { legacyRole: true },
  });
  return row?.legacyRole ?? null;
}

/**
 * PR 1B — conta em mais de um escritório: o que é da CONTA (e-mail, senha,
 * status) não pode ser mudado por um escritório só, porque valeria nos
 * outros. Trocar e-mail ou senha de uma conta compartilhada daria a um
 * administrador do escritório B o acesso da pessoa no escritório A. Quem
 * resolve é a própria pessoa (perfil, "esqueci a senha") ou o suporte.
 */
export class SharedAccountChangeError extends UserRepositoryError {
  constructor() {
    super(
      "Esta pessoa também pertence a outro escritório. E-mail, senha e status da conta só podem ser alterados por ela mesma ou pelo suporte.",
      409,
    );
  }
}

function generateTempPassword(): string {
  return crypto.randomBytes(9).toString("base64url"); // 12 chars, url-safe
}

/**
 * PR 1B: a lista mostra o cargo, o departamento principal, o gestor e as
 * personalizações do VÍNCULO deste escritório — nunca os de outro escritório
 * em que a mesma pessoa esteja.
 */
const listSelect = {
  rbacStatus: true,
  roleId: true,
  jobRole: { select: { id: true, name: true, tenantId: true } },
  primaryDepartment: { select: { name: true, tenantId: true } },
  manager: { select: { name: true } },
  _count: { select: { permissionOverrides: true } },
  user: {
    select: {
      id: true,
      kind: true,
      name: true,
      email: true,
      status: true,
      bookable: true,
      lastLoginAt: true,
      createdAt: true,
    },
  },
} satisfies Prisma.TenantMembershipSelect;

type ListRow = Prisma.TenantMembershipGetPayload<{ select: typeof listSelect }>;

function toListDTO(row: ListRow, tenantId: string): UserListItemDTO {
  const jobRole = row.jobRole?.tenantId === tenantId ? row.jobRole : null;
  const department =
    row.primaryDepartment?.tenantId === tenantId ? row.primaryDepartment : null;
  return {
    id: row.user.id,
    kind: row.user.kind,
    name: row.user.name,
    email: row.user.email,
    jobRoleId: jobRole?.id ?? null,
    jobRoleName: jobRole?.name ?? null,
    primaryDepartmentName: department?.name ?? null,
    managerName: row.manager?.name ?? null,
    status: row.user.status,
    bookable: row.user.bookable,
    hasCustomPermissions: row._count.permissionOverrides > 0,
    accessUnderReview: row.rbacStatus !== "ACTIVE",
    lastLoginAt: row.user.lastLoginAt?.toISOString() ?? null,
    createdAt: row.user.createdAt.toISOString(),
  };
}

export async function listUsers(tenantId: string): Promise<UserListItemDTO[]> {
  const rows = await prisma.tenantMembership.findMany({
    where: { tenantId, active: true },
    select: listSelect,
    orderBy: { user: { createdAt: "asc" } },
  });
  return rows.map((row) => toListDTO(row, tenantId));
}

export async function getPendingItemsSummary(
  userId: number,
): Promise<PendingItemsSummary> {
  const [actions, processes, deadlines, hearings, agreements, attendances] =
    await Promise.all([
      prisma.legalAction.count({
        where: {
          responsibleId: userId,
          stage: { key: { notIn: [...TERMINAL_ACTION_STAGE_KEYS] } },
        },
      }),
      prisma.process.count({ where: { responsibleLawyerId: userId } }),
      prisma.deadline.count({
        where: { responsibleId: userId, completedAt: null },
      }),
      prisma.hearing.count({
        where: { responsibleId: userId, status: "agendada" },
      }),
      prisma.agreement.count({
        where: {
          responsibleId: userId,
          installments: { some: { financialEntry: { canceledAt: null } } },
        },
      }),
      prisma.attendance.count({ where: { createdById: userId } }),
    ]);
  return { actions, processes, deadlines, hearings, agreements, attendances };
}

export async function getUserDetail(
  id: number,
  tenantId: string,
): Promise<UserDetailDTO | null> {
  // PR 1B: cargo, departamentos, gestor e permissões do VÍNCULO deste
  // escritório. Os de outro escritório da mesma pessoa não aparecem.
  const membership = await prisma.tenantMembership.findFirst({
    where: { userId: id, tenantId, active: true },
    select: {
      rbacStatus: true,
      managerUserId: true,
      manager: { select: { name: true } },
      primaryDepartmentId: true,
      primaryDepartment: { select: { name: true, tenantId: true } },
      jobRole: { select: { id: true, name: true, tenantId: true } },
      user: {
        select: {
          id: true,
          kind: true,
          name: true,
          email: true,
          phone: true,
          status: true,
          bookable: true,
          adminNotes: true,
          additionalDepartments: {
            where: { department: { tenantId } },
            select: { departmentId: true },
          },
          mustChangePassword: true,
          lastLoginAt: true,
          createdAt: true,
          updatedAt: true,
          _count: { select: { posts: true } },
        },
      },
    },
  });
  if (!membership) return null;
  const user = membership.user;
  const jobRole =
    membership.jobRole?.tenantId === tenantId ? membership.jobRole : null;
  const primaryDepartment =
    membership.primaryDepartment?.tenantId === tenantId
      ? membership.primaryDepartment
      : null;

  const [effective, pendingItems] = await Promise.all([
    getEffectivePermissions(id, tenantId),
    getPendingItemsSummary(id),
  ]);

  const permissions: UserDetailDTO["permissions"] = {};
  for (const resourceDef of RESOURCE_CATALOG) {
    for (const action of resourceDef.actions) {
      const key = permissionKey(resourceDef.resource, action);
      const grant = effective.get(key);
      permissions[key] = {
        granted: Boolean(grant),
        scope: grant?.scope ?? "ALL",
        isOverride: grant?.isOverride ?? false,
      };
    }
  }

  return {
    id: user.id,
    kind: user.kind,
    name: user.name,
    email: user.email,
    phone: user.phone,
    status: user.status,
    bookable: user.bookable,
    adminNotes: user.adminNotes,
    jobRoleId: jobRole?.id ?? null,
    jobRoleName: jobRole?.name ?? null,
    primaryDepartmentId: primaryDepartment
      ? membership.primaryDepartmentId
      : null,
    primaryDepartmentName: primaryDepartment?.name ?? null,
    additionalDepartmentIds: user.additionalDepartments.map(
      (d) => d.departmentId,
    ),
    managerId: membership.managerUserId,
    managerName: membership.manager?.name ?? null,
    accessUnderReview: membership.rbacStatus !== "ACTIVE",
    mustChangePassword: user.mustChangePassword,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    postCount: user._count.posts,
    permissions,
    pendingItems,
  };
}

/** Sincroniza `UserPermissionOverride` a partir do estado DESEJADO completo
 * (Épico 25/27): só cria override onde o desejado diverge do template do
 * cargo — nunca grava "ruído" idêntico ao template (isso é o que faz
 * `hasCustomizations` funcionar como indicador confiável, Épico 29). */
export async function syncUserPermissionOverrides(
  userId: number,
  jobRoleId: number | null,
  desired: CreateUserInput["permissions"],
  actorId: number,
  tx: Prisma.TransactionClient,
  /** PR 1A: vínculo do escritório em que a edição foi feita (escrita dupla). */
  membershipId: string,
): Promise<{ detachedRemoved: number }> {
  if (desired.length === 0) return { detachedRemoved: 0 };

  const [templateGrants, resolvedIds] = await Promise.all([
    jobRoleId
      ? tx.rolePermission.findMany({
          where: { roleId: jobRoleId },
          select: {
            scope: true,
            permission: { select: { resource: true, action: true } },
          },
        })
      : Promise.resolve([]),
    // Cria as linhas de `Permission` que faltarem (mesmo bug do
    // `syncPermissions` de Cargos): sem isso, permissão marcada para o
    // usuário era descartada em silêncio quando o seed não tinha rodado.
    resolvePermissionIds(desired, tx),
  ]);
  const templateByKey = new Map(
    templateGrants.map((g) => [
      permissionKey(g.permission.resource, g.permission.action),
      g.scope,
    ]),
  );
  const permissionIdByKey = new Map(
    Array.from(resolvedIds.entries()).map(([key, id]) => {
      const [resource, action] = key.split(":");
      return [permissionKey(resource, action), id];
    }),
  );

  // PR 1B: só as exceções DESTE vínculo são substituídas; as que a pessoa
  // tem em outro escritório ficam como estão.
  await tx.userPermissionOverride.deleteMany({ where: { membershipId } });

  const rows: Prisma.UserPermissionOverrideCreateManyInput[] = [];
  for (const item of desired) {
    const key = permissionKey(item.resource, item.action);
    const permissionId = permissionIdByKey.get(key);
    if (!permissionId) continue;

    const templateScope = templateByKey.get(key);
    const templateGrants2 = templateScope !== undefined;

    if (item.granted && !templateGrants2) {
      rows.push({
        userId,
        permissionId,
        effect: "ALLOW",
        scope: item.scope,
        grantedById: actorId,
        membershipId,
      });
    } else if (
      item.granted &&
      templateGrants2 &&
      templateScope !== item.scope
    ) {
      // Mesma permissão, escopo diferente do template — ainda é uma
      // personalização (ex.: cargo dá DEPARTMENT, admin restringe a SELF).
      rows.push({
        userId,
        permissionId,
        effect: "ALLOW",
        scope: item.scope,
        grantedById: actorId,
        membershipId,
      });
    } else if (!item.granted && templateGrants2) {
      rows.push({
        userId,
        permissionId,
        effect: "DENY",
        scope: null,
        grantedById: actorId,
        membershipId,
      });
    }
    // !item.granted && !templateGrants2 → já é negado por padrão, sem override.
  }

  let detachedRemoved = 0;
  if (rows.length > 0) {
    // Hotfix do PR 1A: DENY desvinculado (de um vínculo já removido) não vale
    // no PR 1B, que lê por vínculo. Se ocupa a vaga de uma exceção que este
    // escritório quer gravar, sai (contado na auditoria) em vez de travar a
    // edição. ALLOW desvinculado não existe (CHECK no banco).
    detachedRemoved = (
      await tx.userPermissionOverride.deleteMany({
        where: {
          userId,
          membershipId: null,
          detachedAt: { not: null },
          permissionId: { in: rows.map((r) => r.permissionId) },
        },
      })
    ).count;
    // `@@unique([userId, permissionId])` ainda é global (removê-lo é do PR
    // com a FORGE): uma exceção da mesma permissão em outro vínculo (ou sem
    // vínculo, de antes do backfill) impediria gravar. Recusa com mensagem
    // genérica, sem dizer qual escritório nem qual permissão.
    const taken = await tx.userPermissionOverride.count({
      where: {
        userId,
        permissionId: { in: rows.map((r) => r.permissionId) },
      },
    });
    if (taken > 0) {
      throw new UserRepositoryError(
        "Não foi possível salvar as permissões personalizadas desta pessoa neste escritório. Procure o suporte.",
        409,
      );
    }
    await tx.userPermissionOverride.createMany({ data: rows });
  }
  return { detachedRemoved };
}

export async function createUser(
  input: CreateUserInput,
  actorId: number,
  tenantId: string,
  actorRole: string,
): Promise<{ userId: number; tempPassword: string | null }> {
  const exists = await prisma.user.findUnique({
    where: { email: input.email.toLowerCase() },
  });
  if (exists)
    throw new UserRepositoryError("Já existe um usuário com este e-mail.", 409);

  // Nunca atribuir um cargo (template de permissões) de OUTRO tenant.
  const jobRole = input.jobRoleId
    ? await prisma.role.findFirst({
        where: { id: input.jobRoleId, tenantId },
      })
    : null;
  if (input.jobRoleId && !jobRole) {
    throw new UserRepositoryError("Cargo não encontrado.", 400);
  }
  const legacyRole = deriveLegacyRole(jobRole?.name ?? null);
  assertActorCanManageRole(actorRole, legacyRole);
  await assertUserRelationsInTenant(tenantId, input);
  await assertUserSeat(tenantId);

  const usesTempPassword = !input.password;
  const rawPassword = input.password || generateTempPassword();
  if (rawPassword.length < 8) {
    throw new UserRepositoryError(
      "A senha deve ter ao menos 8 caracteres.",
      400,
    );
  }
  const passwordHash = await hashPassword(rawPassword);

  const bookable =
    input.bookable !== undefined
      ? input.bookable
      : jobRole?.name === "Advogado";

  const userId = await prisma.$transaction(async (tx) => {
    // BUG-002: a vaga é conferida de novo AQUI, sob a trava da cota do
    // escritório (a checagem acima é só antecipada, antes do bcrypt).
    await lockTenantQuota(tx, tenantId, "users");
    await assertUserSeat(tenantId, tx);
    const user = await tx.user.create({
      data: {
        name: input.name,
        email: input.email.toLowerCase(),
        phone: input.phone ?? null,
        passwordHash,
        role: legacyRole,
        active: input.status === "ACTIVE",
        status: input.status,
        roleId: input.jobRoleId ?? null,
        primaryDepartmentId: input.primaryDepartmentId ?? null,
        managerId: input.managerId ?? null,
        bookable,
        adminNotes: input.adminNotes ?? null,
        mustChangePassword: usesTempPassword || input.status === "INVITED",
      },
      select: { id: true },
    });

    // Fase 1.2E (MT-4) — todo usuário criado pelo painel precisa nascer
    // MEMBRO do tenant de quem o criou; sem isso, o usuário novo não
    // conseguiria acessar nada tenant-aware (nenhum `requireTenantPermission`
    // resolveria um tenant ativo para ele).
    // PR 1A: o vínculo nasce com o RBAC deste escritório (escrita dupla).
    const membership = await tx.tenantMembership.create({
      data: {
        tenantId,
        userId: user.id,
        role: "member",
        active: true,
        ...membershipRbacData({
          roleId: input.jobRoleId ?? null,
          legacyRole,
          primaryDepartmentId: input.primaryDepartmentId ?? null,
          managerUserId: input.managerId ?? null,
        }),
      },
      select: { id: true },
    });

    if (input.additionalDepartmentIds.length > 0) {
      await tx.userDepartment.createMany({
        data: input.additionalDepartmentIds.map((departmentId) => ({
          userId: user.id,
          departmentId,
        })),
      });
    }

    await syncUserPermissionOverrides(
      user.id,
      input.jobRoleId ?? null,
      input.permissions,
      actorId,
      tx,
      membership.id,
    );
    // BUG-022: audit dentro da MESMA transação — antes rodava depois dela
    // fechar; uma falha aqui não deve deixar o usuário criado sem trilha.
    await recordAudit(
      {
        actorId,
        action: "USER_CREATED",
        entityType: "User",
        entityId: user.id,
        changes: {
          name: input.name,
          email: input.email,
          jobRoleId: input.jobRoleId ?? null,
        },
      },
      tx,
    );
    return user.id;
  });

  return { userId, tempPassword: usesTempPassword ? rawPassword : null };
}

export async function updateUser(
  id: number,
  input: UpdateUserInput,
  actorId: number,
  actorRole: string,
  tenantId: string,
): Promise<void> {
  await assertUserInTenant(id, tenantId);
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) throw new UserRepositoryError("Usuário não encontrado.", 404);
  // PR 1B: o RBAC atual da pessoa É o do vínculo deste escritório.
  const current = await prisma.tenantMembership.findFirst({
    where: { userId: id, tenantId, active: true },
    select: {
      legacyRole: true,
      rbacStatus: true,
      roleId: true,
      primaryDepartmentId: true,
      managerUserId: true,
    },
  });
  if (!current) throw new UserRepositoryError("Usuário não encontrado.", 404);
  assertActorCanManageRole(actorRole, current.legacyRole);

  if (input.email.toLowerCase() !== existing.email) {
    const conflict = await prisma.user.findUnique({
      where: { email: input.email.toLowerCase() },
    });
    if (conflict)
      throw new UserRepositoryError(
        "Já existe um usuário com este e-mail.",
        409,
      );
  }

  const isSelf = actorId === id;
  if (isSelf && input.status !== "ACTIVE") {
    throw new UserRepositoryError(
      "Você não pode desativar/suspender a si mesmo.",
      400,
    );
  }
  if (input.managerId === id) {
    throw new UserRepositoryError(
      "A pessoa não pode ser gestora de si mesma.",
      400,
    );
  }

  // Nunca atribuir um cargo (template de permissões) de OUTRO tenant.
  const jobRole = input.jobRoleId
    ? await prisma.role.findFirst({
        where: { id: input.jobRoleId, tenantId },
      })
    : null;
  if (input.jobRoleId && !jobRole) {
    throw new UserRepositoryError("Cargo não encontrado.", 400);
  }
  if (isSelf && jobRole?.name !== "Administrador" && actorRole === "ADMIN") {
    throw new UserRepositoryError(
      "Você não pode rebaixar o seu próprio cargo.",
      400,
    );
  }
  const legacyRole = deriveLegacyRole(jobRole?.name ?? null);
  assertActorCanManageRole(actorRole, legacyRole);

  const currentDepartments = await prisma.userDepartment.findMany({
    where: { userId: id, department: { tenantId } },
    select: { departmentId: true },
  });
  await assertUserRelationsInTenant(tenantId, input, {
    managerId: current.managerUserId,
    departmentIds: [
      ...(current.primaryDepartmentId != null
        ? [current.primaryDepartmentId]
        : []),
      ...currentDepartments.map((d) => d.departmentId),
    ],
  });

  const wasActiveManager =
    existing.status === "ACTIVE" &&
    current.rbacStatus === "ACTIVE" &&
    (await prisma.role.findFirst({
      where: {
        id: current.roleId ?? -1,
        tenantId,
        permissions: {
          some: { permission: { resource: "users", action: "MANAGE" } },
        },
      },
    })) !== null;
  const willBeActiveManager =
    input.status === "ACTIVE" &&
    Boolean(
      jobRole &&
      (await prisma.rolePermission.findFirst({
        where: {
          roleId: jobRole.id,
          permission: { resource: "users", action: "MANAGE" },
        },
      })),
    );
  if (wasActiveManager && !willBeActiveManager) {
    const { countActiveUsersManagers } =
      await import("@/lib/permissions/repository");
    const remaining = await countActiveUsersManagers(tenantId, id);
    if (remaining < 1) {
      throw new UserRepositoryError(
        "Não é possível remover o último usuário com permissão de gerenciar usuários.",
        400,
      );
    }
  }

  const passwordChanged = Boolean(input.password && input.password.length > 0);
  if (passwordChanged && input.password!.length < 8) {
    throw new UserRepositoryError(
      "A nova senha deve ter ao menos 8 caracteres.",
      400,
    );
  }

  const statusChanged = existing.status !== input.status;
  const emailChanged = input.email.toLowerCase() !== existing.email;
  // Conta compartilhada: e-mail, senha e status são da CONTA, não do vínculo
  // (status já era recusado; e-mail e senha davam o acesso de outro
  // escritório a quem os trocasse — PR 1B).
  const accountChange = statusChanged || emailChanged || passwordChanged;

  if (accountChange) {
    const otherOffices = await countOtherActiveMemberships(id, tenantId);
    if (otherOffices > 0) {
      if (statusChanged) throw new UserHasOtherMembershipsError(otherOffices);
      throw new SharedAccountChangeError();
    }
  }

  // BUG-002: quem estava desativado (sem vaga) volta a ocupar vaga.
  const reoccupiesSeat =
    SEAT_FREE_USER_STATUSES.includes(existing.status) &&
    !SEAT_FREE_USER_STATUSES.includes(input.status);

  await prisma.$transaction(async (tx) => {
    // Trava por pessoa: a mudança de vínculo e o espelho global não competem
    // com a remoção de vínculo nem com outra edição da mesma pessoa.
    await lockUserMemberships(tx, id);
    if (accountChange) {
      const others = await countOtherActiveMemberships(id, tenantId, tx);
      if (others > 0) {
        if (statusChanged) throw new UserHasOtherMembershipsError(others);
        throw new SharedAccountChangeError();
      }
    }
    if (reoccupiesSeat) {
      await lockTenantQuota(tx, tenantId, "users");
      await assertUserSeat(tenantId, tx);
    }
    // Só identidade e conta no `User`. Cargo, papel, departamento e gestor
    // vão para o vínculo; o `User` recebe o espelho no fim.
    await tx.user.update({
      where: { id },
      data: {
        name: input.name,
        email: input.email.toLowerCase(),
        phone: input.phone ?? null,
        active: input.status === "ACTIVE",
        status: input.status,
        bookable: input.bookable ?? existing.bookable,
        adminNotes: input.adminNotes ?? null,
        ...(passwordChanged
          ? { passwordHash: await hashPassword(input.password!) }
          : {}),
        // Suspender/desativar revoga sessões abertas imediatamente (Épico 04).
        // PR 1C: senha nova definida pelo administrador também revoga, como
        // já faziam o reset (`resetUserPassword`) e a troca pela própria
        // pessoa — senão quem já estava logado seguia com a senha antiga.
        ...((statusChanged && input.status !== "ACTIVE") || passwordChanged
          ? { sessionsInvalidatedAt: new Date() }
          : {}),
      },
    });

    // PR 1B: o vínculo deste escritório é a fonte do RBAC. Editar aqui é a
    // revisão autorizada de um vínculo em REVIEW (passa a ACTIVE).
    const membershipId = await syncMembershipRbac(tx, tenantId, id, {
      roleId: input.jobRoleId ?? null,
      legacyRole,
      primaryDepartmentId: input.primaryDepartmentId ?? null,
      managerUserId: input.managerId ?? null,
    });

    // Departamentos adicionais: só os deste escritório são substituídos.
    await tx.userDepartment.deleteMany({
      where: { userId: id, department: { tenantId } },
    });
    if (input.additionalDepartmentIds.length > 0) {
      await tx.userDepartment.createMany({
        data: input.additionalDepartmentIds.map((departmentId) => ({
          userId: id,
          departmentId,
        })),
        skipDuplicates: true,
      });
    }

    const { detachedRemoved } = await syncUserPermissionOverrides(
      id,
      input.jobRoleId ?? null,
      input.permissions,
      actorId,
      tx,
      membershipId,
    );
    await mirrorLegacyUserRbac(tx, id);
    // BUG-022: audit dentro da MESMA transação (antes rodava depois dela).
    await recordAudit(
      {
        actorId,
        tenantId,
        action: statusChanged ? "USER_STATUS_CHANGED" : "USER_UPDATED",
        entityType: "User",
        entityId: id,
        changes: {
          before: {
            role: current.legacyRole,
            status: existing.status,
            roleId: current.roleId,
            rbacStatus: current.rbacStatus,
          },
          after: {
            role: legacyRole,
            status: input.status,
            roleId: input.jobRoleId ?? null,
            rbacStatus: "ACTIVE",
          },
          // Vínculo em REVIEW (ex.: reativado, hotfix do PR 1A) liberado por
          // esta edição: a reativação explícita e autorizada.
          membershipReviewed: current.rbacStatus !== "ACTIVE",
          detachedOverridesRemoved: detachedRemoved,
        },
      },
      tx,
    );
  });
}

export async function resetUserPassword(
  id: number,
  actorId: number,
  tenantId: string,
  actorRole: string,
): Promise<string> {
  await assertUserInTenant(id, tenantId);
  assertActorCanManageRole(actorRole, await loadTargetRole(id, tenantId));
  // PR 1B: a senha é da conta; em conta compartilhada, resetar daqui daria
  // a este escritório o acesso da pessoa nos outros.
  if ((await countOtherActiveMemberships(id, tenantId)) > 0) {
    throw new SharedAccountChangeError();
  }
  const tempPassword = generateTempPassword();
  const passwordHash = await hashPassword(tempPassword);
  // BUG-022: update + audit na mesma transação.
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: {
        passwordHash,
        mustChangePassword: true,
        sessionsInvalidatedAt: new Date(),
      },
    });
    await recordAudit(
      {
        actorId,
        tenantId,
        action: "PASSWORD_RESET",
        entityType: "User",
        entityId: id,
      },
      tx,
    );
  });
  return tempPassword;
}

/**
 * Troca de senha pelo PRÓPRIO usuário (BUG-009) — sempre exige a senha
 * atual (mesmo quando é a temporária gerada por convite/reset), nunca
 * confia só na sessão. Ao concluir, limpa `mustChangePassword` (a flag só
 * era gravada; nada a consumia até este endpoint existir) e revoga
 * sessões antigas — a rota reemite o cookie do dispositivo atual por
 * cima, para não derrubar quem acabou de trocar.
 */
export async function changeOwnPassword(
  userId: number,
  currentPassword: string,
  newPassword: string,
): Promise<Date> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true, kind: true },
  });
  if (!user || isAgentKind(user.kind))
    throw new UserRepositoryError("Usuário não encontrado.", 404);

  const ok =
    user.passwordHash !== null &&
    (await verifyPassword(currentPassword, user.passwordHash));
  if (!ok) throw new UserRepositoryError("Senha atual incorreta.", 401);

  if (newPassword.length < 8) {
    throw new UserRepositoryError(
      "A nova senha deve ter ao menos 8 caracteres.",
      400,
    );
  }

  const passwordHash = await hashPassword(newPassword);
  // BUG-012: quem chama usa este instante para emitir o cookie novo depois
  // da revogação (ver setSessionCookie `issuedAfter`).
  const sessionsInvalidatedAt = new Date();
  // BUG-022: update + audit na mesma transação.
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        mustChangePassword: false,
        sessionsInvalidatedAt,
      },
    });
    await recordAudit(
      {
        actorId: userId,
        action: "PASSWORD_CHANGED_SELF",
        entityType: "User",
        entityId: userId,
      },
      tx,
    );
  });
  return sessionsInvalidatedAt;
}

/**
 * Feature-074: o titular que entrou pela LeadForge define a senha sem a
 * atual (quem chama confere a marca da entrada por ticket). Só vale enquanto
 * a senha provisória não foi trocada; links de definir senha ainda abertos
 * deixam de valer.
 */
export async function setOwnPasswordAfterOwnerEntry(
  userId: number,
  newPassword: string,
): Promise<Date> {
  if (newPassword.length < 8) {
    throw new UserRepositoryError(
      "A nova senha deve ter ao menos 8 caracteres.",
      400,
    );
  }
  const passwordHash = await hashPassword(newPassword);
  const sessionsInvalidatedAt = new Date();
  await prisma.$transaction(async (tx) => {
    const updated = await tx.user.updateMany({
      where: {
        id: userId,
        mustChangePassword: true,
        status: { in: ["ACTIVE", "INVITED"] },
        ...HUMAN_ONLY,
      },
      data: {
        passwordHash,
        mustChangePassword: false,
        sessionsInvalidatedAt,
      },
    });
    if (updated.count !== 1) {
      throw new UserRepositoryError(
        "Informe a senha atual para trocar a senha.",
        409,
      );
    }
    await tx.passwordResetCode.updateMany({
      where: { userId, usedAt: null },
      data: { usedAt: sessionsInvalidatedAt },
    });
    await recordAudit(
      {
        actorId: userId,
        action: "PASSWORD_SET_OWNER_ENTRY",
        entityType: "User",
        entityId: userId,
      },
      tx,
    );
  });
  return sessionsInvalidatedAt;
}

export async function revokeUserSessions(
  id: number,
  actorId: number,
  tenantId: string,
  actorRole: string,
): Promise<void> {
  await assertUserInTenant(id, tenantId);
  assertActorCanManageRole(actorRole, await loadTargetRole(id, tenantId));
  // Revogar sessões só reduz acesso (vale para a conta inteira), por isso
  // continua permitido em conta compartilhada.
  // BUG-022: update + audit na mesma transação.
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: { sessionsInvalidatedAt: new Date() },
    });
    // PR 1C: grava o escritório que revogou — em conta compartilhada a
    // revogação derruba a sessão nos outros escritórios também.
    await recordAudit(
      {
        actorId,
        tenantId,
        action: "SESSIONS_REVOKED",
        entityType: "User",
        entityId: id,
      },
      tx,
    );
  });
}

/** Conteúdo que o Postgres apagaria em CASCATA junto com o usuário —
 * `Post.author` e `LeadNote.author` são `onDelete: Cascade` no schema. Só
 * esses dois; o resto das relações é `SetNull` e sobrevive. */
export interface CascadeContentSummary {
  posts: number;
  leadNotes: number;
}

/** Erro específico de "tem conteúdo que seria apagado junto" — carrega as
 * contagens para a UI oferecer a transferência ao invés de só barrar. */
export class UserHasContentError extends UserRepositoryError {
  constructor(public content: CascadeContentSummary) {
    super(
      "Este usuário tem conteúdo que seria apagado junto. Escolha para quem transferir antes de excluir.",
      409,
    );
  }
}

/**
 * Usuário ainda tem vínculo ativo em outro escritório. A exclusão física
 * global apagaria o membership alheio (Cascade em `TenantMembership.userId`);
 * o caminho certo é `removeUserFromTenant` neste escritório.
 */
export class UserHasOtherMembershipsError extends UserRepositoryError {
  constructor(public otherTenantCount: number) {
    super(
      "Este usuário ainda pertence a outro escritório. Remova o vínculo neste escritório em vez de excluir a conta.",
      409,
    );
  }
}

/** Artigos + anotações de CRM de um usuário (o que morre em cascata).
 * `Post` não tem `tenantId` — a contagem de artigos é sempre global.
 * Anotações respeitam o escritório do lead quando `tenantId` é informado. */
export async function getCascadeContentSummary(
  userId: number,
  tenantId?: string,
): Promise<CascadeContentSummary> {
  const [posts, leadNotes] = await Promise.all([
    prisma.post.count({ where: { authorId: userId } }),
    prisma.leadNote.count({
      where: {
        authorId: userId,
        ...(tenantId ? { lead: { tenantId } } : {}),
      },
    }),
  ]);
  return { posts, leadNotes };
}

async function countOtherActiveMemberships(
  userId: number,
  tenantId: string,
  db: { tenantMembership: typeof prisma.tenantMembership } = prisma,
): Promise<number> {
  return db.tenantMembership.count({
    where: { userId, active: true, NOT: { tenantId } },
  });
}

/** Trava por usuário na transação: exclusão e remoção de vínculo não competem. */
export async function lockUserMemberships(
  tx: Prisma.TransactionClient,
  userId: number,
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"legispro:user-membership"}), ${userId}::int)`;
}

/**
 * Remove só o vínculo deste escritório. A conta e os outros memberships
 * permanecem. Use quando o usuário é compartilhado; a exclusão física fica
 * para `deleteUser` quando não houver mais vínculos ativos.
 */
export async function removeUserFromTenant(
  id: number,
  actorId: number,
  tenantId: string,
  actorRole: string,
): Promise<void> {
  await assertUserInTenant(id, tenantId);
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, status: true },
  });
  if (!user) throw new UserRepositoryError("Usuário não encontrado.", 404);

  if (id === actorId) {
    throw new UserRepositoryError(
      "Você não pode remover o próprio vínculo com este escritório.",
      400,
    );
  }

  // PR 1B: papel e cargo do vínculo DESTE escritório.
  const membership = await prisma.tenantMembership.findFirst({
    where: { userId: id, tenantId, active: true },
    select: { id: true, role: true, legacyRole: true, roleId: true },
  });
  if (!membership) {
    throw new UserRepositoryError("Usuário não encontrado.", 404);
  }
  assertActorCanManageRole(actorRole, membership.legacyRole);

  // Último gestor ativo neste escritório: a proteção vale na remoção de
  // vínculo (status global pode continuar ACTIVE por causa de outro office).
  if (user.status === "ACTIVE") {
    const managesUsers =
      (await prisma.role.findFirst({
        where: {
          id: membership.roleId ?? -1,
          tenantId,
          permissions: {
            some: { permission: { resource: "users", action: "MANAGE" } },
          },
        },
      })) !== null;
    if (managesUsers) {
      const { countActiveUsersManagers } =
        await import("@/lib/permissions/repository");
      if ((await countActiveUsersManagers(tenantId, id)) < 1) {
        throw new UserRepositoryError(
          "Não é possível remover o último usuário com permissão de gerenciar usuários neste escritório.",
          400,
        );
      }
    }
  }

  if (membership.role === "owner") {
    const otherOwners = await prisma.tenantMembership.count({
      where: {
        tenantId,
        role: "owner",
        active: true,
        NOT: { userId: id },
      },
    });
    if (otherOwners < 1) {
      throw new UserRepositoryError(
        "Não é possível remover o único titular (owner) deste escritório.",
        400,
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    await lockUserMemberships(tx, id);
    const stillHere = await tx.tenantMembership.findFirst({
      where: { userId: id, tenantId, active: true },
      select: { id: true },
    });
    if (!stillHere) {
      throw new UserRepositoryError("Usuário não encontrado.", 404);
    }
    // Quem tinha esta pessoa como gestor NESTE escritório fica sem gestor
    // aqui (os outros escritórios não mudam).
    const managed = await tx.tenantMembership.findMany({
      where: { tenantId, managerUserId: id },
      select: { userId: true },
    });
    await tx.tenantMembership.delete({ where: { id: membership.id } });
    // Hotfix do PR 1A: os overrides do vínculo removido não são apagados.
    // O banco (triggers) arquiva o ALLOW e deixa o DENY desvinculado; no
    // PR 1B nenhum dos dois vale, porque a leitura é por vínculo.
    await tx.tenantMembership.updateMany({
      where: { tenantId, managerUserId: id },
      data: { managerUserId: null },
    });
    // PR 1B: deixa de gerir departamentos DESTE escritório e sai dos
    // departamentos adicionais dele (os de outros escritórios ficam).
    await tx.department.updateMany({
      where: { tenantId, managerId: id },
      data: { managerId: null },
    });
    await tx.userDepartment.deleteMany({
      where: { userId: id, department: { tenantId } },
    });
    // Espelho global (rollback) da pessoa removida e de quem perdeu o gestor.
    for (const userId of new Set([id, ...managed.map((m) => m.userId)])) {
      await mirrorLegacyUserRbac(tx, userId);
    }
    await recordAudit(
      {
        actorId,
        tenantId,
        action: "USER_MEMBERSHIP_REMOVED",
        entityType: "User",
        entityId: id,
        changes: {
          tenantId,
          name: user.name,
          email: user.email,
          membershipRole: membership.role,
        },
      },
      tx,
    );
  });
}

/**
 * Exclusão FÍSICA de um usuário. Diferente de desativar (`status`), aqui a
 * linha some do banco de vez — irreversível.
 *
 * Guardas obrigatórias, na ordem em que barram:
 *  0. Feature-049.5B (pedido do dono): só exclui quem já foi DESATIVADO
 *     (`INACTIVE`/`SUSPENDED`). Ativo ou convidado → desativar primeiro.
 *     A trava do último gestor ativo acontece na desativação (`updateUser`),
 *     porque neste ponto o status já não é ACTIVE.
 *  1. Não pode excluir a si mesmo (mesmo motivo de não poder se desativar).
 *  2. Não pode excluir quem ainda tem membership ativo em OUTRO escritório —
 *     isso apagaria o vínculo alheio. Use `removeUserFromTenant`.
 *  3. Artigos do blog e anotações de CRM são `onDelete: Cascade` no schema,
 *     ou seja, sumiriam junto silenciosamente. Quando existem, é obrigatório
 *     informar `transferContentToUserId` — a transferência e o delete rodam
 *     na MESMA transação. Anotações só do escritório atual; artigos não têm
 *     `tenantId` e só se transferem na exclusão global (sem outros vínculos).
 *
 * O resto das relações do usuário é `onDelete: SetNull` (processos, ações,
 * acordos, prazos, audiências, auditoria...): os registros SOBREVIVEM e só
 * ficam sem responsável.
 */
export async function deleteUser(
  id: number,
  actorId: number,
  tenantId: string,
  actorRole: string,
  transferContentToUserId?: number,
): Promise<void> {
  await assertUserInTenant(id, tenantId);
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, status: true },
  });
  if (!user) throw new UserRepositoryError("Usuário não encontrado.", 404);
  assertActorCanManageRole(actorRole, await loadTargetRole(id, tenantId));

  if (id === actorId) {
    throw new UserRepositoryError("Você não pode excluir a si mesmo.", 400);
  }

  if (!DELETABLE_STATUSES.includes(user.status)) {
    throw new UserRepositoryError(DEACTIVATE_FIRST_MESSAGE, 409);
  }

  const otherOffices = await countOtherActiveMemberships(id, tenantId);
  if (otherOffices > 0) {
    throw new UserHasOtherMembershipsError(otherOffices);
  }

  const content = await getCascadeContentSummary(id, tenantId);
  const hasContent = content.posts + content.leadNotes > 0;

  if (hasContent && !transferContentToUserId) {
    throw new UserHasContentError(content);
  }

  if (transferContentToUserId) {
    if (transferContentToUserId === id) {
      throw new UserRepositoryError(
        "Escolha um usuário diferente para receber o conteúdo.",
        400,
      );
    }
    // Nunca transfere conteúdo (artigos, anotações de CRM) para um usuário
    // de OUTRO tenant, mesmo que ativo.
    await assertUserInTenant(transferContentToUserId, tenantId);
    const target = await prisma.user.findUnique({
      where: { id: transferContentToUserId },
      select: { id: true, status: true },
    });
    if (!target || target.status !== "ACTIVE") {
      throw new UserRepositoryError(
        "O usuário que vai receber o conteúdo precisa estar ativo.",
        400,
      );
    }
  }

  // BUG-022: auditoria DENTRO da transação, depois do delete.
  await prisma.$transaction(async (tx) => {
    await lockUserMemberships(tx, id);
    const others = await countOtherActiveMemberships(id, tenantId, tx);
    if (others > 0) throw new UserHasOtherMembershipsError(others);

    if (transferContentToUserId && hasContent) {
      // Post não tem tenantId: só transferimos na exclusão global (já
      // confirmada sem outros vínculos). LeadNote: só leads deste escritório.
      await tx.post.updateMany({
        where: { authorId: id },
        data: { authorId: transferContentToUserId },
      });
      await tx.leadNote.updateMany({
        where: { authorId: id, lead: { tenantId } },
        data: { authorId: transferContentToUserId },
      });
    }
    await tx.user.delete({ where: { id } });
    await recordAudit(
      {
        actorId,
        action: "USER_DELETED",
        entityType: "User",
        entityId: id,
        changes: {
          name: user.name,
          email: user.email,
          status: user.status,
          tenantId,
          transferredContentTo: transferContentToUserId ?? null,
          transferredPosts: content.posts,
          transferredLeadNotes: content.leadNotes,
        },
      },
      tx,
    );
  });
}

const TRANSFERABLE: Record<
  | "actions"
  | "processes"
  | "deadlines"
  | "hearings"
  | "agreements"
  | "attendances",
  {
    model:
      | "legalAction"
      | "process"
      | "deadline"
      | "hearing"
      | "agreement"
      | "attendance";
    field: string;
  }
> = {
  actions: { model: "legalAction", field: "responsibleId" },
  processes: { model: "process", field: "responsibleLawyerId" },
  deadlines: { model: "deadline", field: "responsibleId" },
  hearings: { model: "hearing", field: "responsibleId" },
  agreements: { model: "agreement", field: "responsibleId" },
  attendances: { model: "attendance", field: "createdById" },
};

/** Transferência de responsabilidade (Épico 37/38) — transacional. */
export async function transferResponsibilities(
  fromUserId: number,
  toUserId: number,
  items: Array<keyof typeof TRANSFERABLE>,
  actorId: number,
  tenantId: string,
): Promise<Record<string, number>> {
  if (fromUserId === toUserId) {
    throw new UserRepositoryError(
      "Escolha um usuário diferente para transferir.",
      400,
    );
  }
  // Os dois lados da transferência precisam ser deste tenant — nunca move
  // a responsabilidade de um processo/prazo/etc. para um usuário de fora.
  await assertUserInTenant(fromUserId, tenantId);
  await assertUserInTenant(toUserId, tenantId);
  const target = await prisma.user.findUnique({ where: { id: toUserId } });
  if (!target || target.status !== "ACTIVE") {
    throw new UserRepositoryError(
      "O usuário de destino precisa estar ativo.",
      400,
    );
  }

  const result: Record<string, number> = {};
  await prisma.$transaction(async (tx) => {
    for (const item of items) {
      const { model, field } = TRANSFERABLE[item];
      // Fase 1.2E (MT-4) — `tenantId` direto no `attendance`/`booking`-like
      // models já não se aplica aqui (nenhum dos 6 é polimórfico), mas os
      // dois com relação indireta (deadline/hearing → process) e os diretos
      // (legalAction/process/agreement/attendance) filtram por tenant do
      // mesmo jeito: nunca reatribuir por `[field]: fromUserId` sozinho, que
      // bateria em QUALQUER tenant onde o mesmo id de usuário existisse.
      const where: Record<string, unknown> =
        model === "deadline" || model === "hearing"
          ? { [field]: fromUserId, process: { tenantId } }
          : { [field]: fromUserId, tenantId };
      const updateResult = await (
        tx[model] as unknown as {
          updateMany: (args: {
            where: Record<string, unknown>;
            data: Record<string, unknown>;
          }) => Promise<{ count: number }>;
        }
      ).updateMany({
        where,
        data: { [field]: toUserId },
      });
      result[item] = updateResult.count;
    }
    // BUG-022: audit dentro da MESMA transação (antes rodava depois dela).
    await recordAudit(
      {
        actorId,
        action: "RESPONSIBILITIES_TRANSFERRED",
        entityType: "User",
        entityId: fromUserId,
        changes: { toUserId, items, result },
      },
      tx,
    );
  });

  return result;
}
