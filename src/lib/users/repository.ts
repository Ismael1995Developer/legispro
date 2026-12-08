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
import { RESOURCE_CATALOG, permissionKey } from "@/lib/permissions/catalog";
import { resolvePermissionIds } from "@/lib/permissions/resolve";
import {
  deriveLegacyRole,
  isVisibleOverride,
  membershipRbacData,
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
 */
async function assertUserInTenant(
  userId: number,
  tenantId: string,
): Promise<void> {
  const membership = await prisma.tenantMembership.findFirst({
    where: { userId, tenantId, active: true },
    select: { id: true },
  });
  if (!membership) {
    throw new UserRepositoryError("Usuário não encontrado.", 404);
  }
}

/**
 * SEC-013 — gestor e departamentos do usuário precisam ser deste escritório.
 * Antes, `managerId`/`primaryDepartmentId`/`additionalDepartmentIds` de
 * outro escritório eram gravados sem checagem (a FK só garante que o id
 * existe). Departamentos são listados na tela sempre por `tenantId`, então a
 * mesma regra vale aqui.
 */
async function assertUserRelationsInTenant(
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
      where: { userId: input.managerId, tenantId, active: true },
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

/** Papel legado (`User.role`) do usuário-alvo, já confirmado como do escritório. */
async function loadTargetRole(id: number): Promise<string | null> {
  const row = await prisma.user.findUnique({
    where: { id },
    select: { role: true },
  });
  return row?.role ?? null;
}

function generateTempPassword(): string {
  return crypto.randomBytes(9).toString("base64url"); // 12 chars, url-safe
}

const listSelect = {
  id: true,
  name: true,
  email: true,
  status: true,
  bookable: true,
  lastLoginAt: true,
  createdAt: true,
  jobRole: { select: { id: true, name: true } },
  primaryDepartment: { select: { name: true } },
  manager: { select: { name: true } },
  _count: { select: { permissionOverrides: true } },
} satisfies Prisma.UserSelect;

type ListRow = Prisma.UserGetPayload<{ select: typeof listSelect }>;

function toListDTO(row: ListRow): UserListItemDTO {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    jobRoleId: row.jobRole?.id ?? null,
    jobRoleName: row.jobRole?.name ?? null,
    primaryDepartmentName: row.primaryDepartment?.name ?? null,
    managerName: row.manager?.name ?? null,
    status: row.status,
    bookable: row.bookable,
    hasCustomPermissions: row._count.permissionOverrides > 0,
    lastLoginAt: row.lastLoginAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listUsers(tenantId: string): Promise<UserListItemDTO[]> {
  const rows = await prisma.user.findMany({
    where: { tenantMemberships: { some: { tenantId, active: true } } },
    select: listSelect,
    orderBy: { createdAt: "asc" },
  });
  return rows.map(toListDTO);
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
  const user = await prisma.user.findFirst({
    where: { id, tenantMemberships: { some: { tenantId, active: true } } },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      status: true,
      bookable: true,
      adminNotes: true,
      managerId: true,
      manager: { select: { name: true } },
      primaryDepartmentId: true,
      primaryDepartment: { select: { name: true } },
      jobRole: { select: { id: true, name: true } },
      mustChangePassword: true,
      lastLoginAt: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { posts: true } },
    },
  });
  if (!user) return null;

  // Hotfix PR 1A: cargo, departamentos e gestor só aparecem quando são deste
  // escritório — a tela devolve o que mostra, e a edição recusa dado de
  // outro escritório.
  const [effective, pendingItems, view] = await Promise.all([
    getEffectivePermissions(id),
    getPendingItemsSummary(id),
    loadOfficeRbacView(id, tenantId),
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
    name: user.name,
    email: user.email,
    phone: user.phone,
    status: user.status,
    bookable: user.bookable,
    adminNotes: user.adminNotes,
    jobRoleId: view?.jobRoleId ?? null,
    jobRoleName: view?.jobRoleId != null ? (user.jobRole?.name ?? null) : null,
    primaryDepartmentId: view?.primaryDepartmentId ?? null,
    primaryDepartmentName:
      view?.primaryDepartmentId != null
        ? (user.primaryDepartment?.name ?? null)
        : null,
    additionalDepartmentIds: view?.additionalDepartmentIds ?? [],
    managerId: view?.managerId ?? null,
    managerName: view?.managerId != null ? (user.manager?.name ?? null) : null,
    mustChangePassword: user.mustChangePassword,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    postCount: user._count.posts,
    permissions,
    pendingItems,
  };
}

type OverrideRow = { effect: "ALLOW" | "DENY"; scope: string | null };

/** Linha de override que o estado desejado pede para UMA permissão (Épico
 * 25/27): só onde diverge do template do cargo — nunca "ruído" idêntico ao
 * template (é o que faz `hasCustomizations` ser um indicador confiável). */
function desiredOverride(
  item: CreateUserInput["permissions"][number],
  templateScope: string | undefined,
): OverrideRow | null {
  const templateGrants = templateScope !== undefined;
  if (item.granted && !templateGrants) {
    return { effect: "ALLOW", scope: item.scope };
  }
  if (item.granted && templateGrants && templateScope !== item.scope) {
    // Mesma permissão, escopo diferente do template — ainda é uma
    // personalização (ex.: cargo dá DEPARTMENT, admin restringe a SELF).
    return { effect: "ALLOW", scope: item.scope };
  }
  if (!item.granted && templateGrants) {
    return { effect: "DENY", scope: null };
  }
  // !item.granted && !templateGrants → já é negado por padrão, sem override.
  return null;
}

/** Desfecho de uma permissão para a leitura de hoje: negada ou concedida
 * com um escopo. `row` é a linha que a leitura enxerga (ou nenhuma). */
function overrideOutcome(
  row: OverrideRow | null,
  templateScope: string | undefined,
): string {
  if (row?.effect === "DENY") return "deny";
  if (row?.effect === "ALLOW") return `allow:${row.scope ?? "ALL"}`;
  return templateScope !== undefined ? `allow:${templateScope}` : "deny";
}

/**
 * Hotfix PR 1A — a edição num escritório mexeria numa regra de permissão
 * gravada por OUTRO escritório (a mesma pessoa só tem uma linha por
 * permissão). Nada é salvo.
 */
export class OverrideOfOtherOfficeError extends UserRepositoryError {
  constructor() {
    super(
      "Esta pessoa tem uma regra de permissão definida por outro escritório que conflita com esta alteração. Nada foi salvo.",
      409,
    );
  }
}

/**
 * Sincroniza `UserPermissionOverride` a partir do estado DESEJADO completo.
 *
 * Hotfix PR 1A — só escreve nas linhas deste escritório: as do vínculo
 * `membershipId` e as legadas ainda sem vínculo (anteriores ao backfill).
 * - Linha de OUTRO vínculo (ativo ou inativo) nunca é apagada nem alterada
 *   daqui. Se o desejado já é o que ela produz, fica como está; se não,
 *   `OverrideOfOtherOfficeError` (409) e nada é salvo.
 * - Linha desvinculada (vínculo removido, `detachedAt`) nunca volta a ser
 *   ligada: fica como histórico enquanto não muda o resultado; se o desejado
 *   pede outra coisa para aquela permissão, sai (contada na auditoria) e dá
 *   lugar a uma linha nova deste vínculo.
 * Antes, `deleteMany({ userId })` apagava as regras de todos os escritórios
 * e recriava tudo neste vínculo.
 */
async function syncUserPermissionOverrides(
  userId: number,
  jobRoleId: number | null,
  desired: CreateUserInput["permissions"],
  actorId: number,
  tx: Prisma.TransactionClient,
  /** Vínculo do escritório em que a edição foi feita. */
  membershipId: string,
): Promise<{ detachedRemoved: number }> {
  if (desired.length === 0) return { detachedRemoved: 0 };

  const [templateGrants, resolvedIds, existing] = await Promise.all([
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
    tx.userPermissionOverride.findMany({
      where: { userId },
      select: {
        id: true,
        permissionId: true,
        effect: true,
        scope: true,
        membershipId: true,
        detachedAt: true,
        membership: { select: { active: true } },
      },
    }),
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
  const rowByPermission = new Map(existing.map((r) => [r.permissionId, r]));
  const isOwn = (row: (typeof existing)[number]) =>
    row.membershipId === membershipId ||
    (row.membershipId === null && row.detachedAt === null);

  const deletes: number[] = [];
  const updates: { id: number; row: OverrideRow }[] = [];
  const creates: Prisma.UserPermissionOverrideCreateManyInput[] = [];
  const handled = new Set<number>();
  let detachedRemoved = 0;

  for (const item of desired) {
    const key = permissionKey(item.resource, item.action);
    const permissionId = permissionIdByKey.get(key);
    if (!permissionId) continue;
    handled.add(permissionId);

    const templateScope = templateByKey.get(key);
    const want = desiredOverride(item, templateScope);
    const create = (row: OverrideRow) =>
      creates.push({
        userId,
        permissionId,
        effect: row.effect,
        scope: row.scope,
        grantedById: actorId,
        membershipId,
      });
    const current = rowByPermission.get(permissionId);

    if (!current) {
      if (want) create(want);
      continue;
    }
    if (isOwn(current)) {
      if (!want) deletes.push(current.id);
      else if (
        current.effect !== want.effect ||
        current.scope !== want.scope ||
        current.membershipId !== membershipId
      ) {
        updates.push({ id: current.id, row: want });
      }
      continue;
    }

    const visible = isVisibleOverride({
      effect: current.effect,
      detachedAt: current.detachedAt,
      membershipId: current.membershipId,
      membershipActive: current.membership?.active ?? null,
    });
    const sameResult =
      overrideOutcome(
        visible
          ? {
              effect: current.effect as OverrideRow["effect"],
              scope: current.scope,
            }
          : null,
        templateScope,
      ) === overrideOutcome(want, templateScope);

    if (current.detachedAt !== null) {
      if (!want && sameResult) continue;
      deletes.push(current.id);
      detachedRemoved += 1;
      if (want) create(want);
      continue;
    }
    // Regra de outro vínculo: nunca é escrita daqui.
    if (!sameResult) throw new OverrideOfOtherOfficeError();
  }

  // Permissões fora do desejado: só as linhas deste escritório saem.
  for (const row of existing) {
    if (!handled.has(row.permissionId) && isOwn(row)) deletes.push(row.id);
  }

  if (deletes.length > 0) {
    await tx.userPermissionOverride.deleteMany({
      where: { id: { in: deletes }, userId },
    });
  }
  for (const { id, row } of updates) {
    await tx.userPermissionOverride.update({
      where: { id },
      data: {
        effect: row.effect,
        scope: row.scope,
        grantedById: actorId,
        membershipId,
      },
    });
  }
  if (creates.length > 0) {
    await tx.userPermissionOverride.createMany({ data: creates });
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

/**
 * Hotfix PR 1A — a conta também está ativa em outro escritório e, até a
 * autorização por escritório, cargo, departamentos, gestor e permissões da
 * pessoa valem em todos eles. Mudar isso daqui mudaria o acesso dela no
 * outro escritório.
 */
export class SharedAccountRbacError extends UserRepositoryError {
  constructor(public otherTenantCount: number) {
    super(
      "Este usuário também pertence a outro escritório, onde o cargo, os departamentos, o gestor e as permissões dele também valem. Para não alterar o acesso dele lá, essas mudanças estão bloqueadas por enquanto. Nome, e-mail, telefone, senha e observações podem ser editados.",
      409,
    );
  }
}

/** O RBAC da pessoa como ESTE escritório pode vê-lo e editá-lo. */
interface OfficeRbacView {
  jobRoleId: number | null;
  primaryDepartmentId: number | null;
  managerId: number | null;
  /** Só departamentos deste escritório, em ordem crescente. */
  additionalDepartmentIds: number[];
}

/**
 * Hotfix PR 1A — o cadastro (global) da pessoa visto de um escritório: cargo,
 * departamentos e gestor só aparecem quando são DESTE escritório. Antes, a
 * tela e a edição de B recebiam o cargo, o departamento e o gestor de A, e
 * salvar sem mexer gravava esses dados de A no vínculo de B.
 */
async function loadOfficeRbacView(
  userId: number,
  tenantId: string,
): Promise<OfficeRbacView | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      roleId: true,
      jobRole: { select: { tenantId: true } },
      primaryDepartmentId: true,
      primaryDepartment: { select: { tenantId: true } },
      managerId: true,
      additionalDepartments: {
        where: { department: { tenantId } },
        select: { departmentId: true },
      },
    },
  });
  if (!user) return null;
  const managerHere =
    user.managerId !== null &&
    (await prisma.tenantMembership.count({
      where: { userId: user.managerId, tenantId, active: true },
    })) > 0;
  return {
    jobRoleId: user.jobRole?.tenantId === tenantId ? user.roleId : null,
    // Departamento legado sem escritório (DB-003) não é "de outro
    // escritório": continua aparecendo, como no SEC-013. A conferência de
    // integridade o aponta antes do PR 1B.
    primaryDepartmentId:
      user.primaryDepartment &&
      (user.primaryDepartment.tenantId === tenantId ||
        user.primaryDepartment.tenantId === null)
        ? user.primaryDepartmentId
        : null,
    managerId: managerHere ? user.managerId : null,
    additionalDepartmentIds: user.additionalDepartments
      .map((d) => d.departmentId)
      .sort((a, b) => a - b),
  };
}

function sameIds(a: readonly number[], b: readonly number[]): boolean {
  const x = [...new Set(a)].sort((m, n) => m - n);
  const y = [...new Set(b)].sort((m, n) => m - n);
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

/** A grade enviada difere das permissões efetivas de hoje? */
async function permissionsDiffer(
  userId: number,
  desired: UpdateUserInput["permissions"],
): Promise<boolean> {
  const effective = await getEffectivePermissions(userId);
  return desired.some((item) => {
    const grant = effective.get(permissionKey(item.resource, item.action));
    if (Boolean(grant) !== item.granted) return true;
    return item.granted && grant!.scope !== item.scope;
  });
}

/**
 * Hotfix PR 1A — regras da edição:
 * - O que é comparado e validado é a visão DESTE escritório
 *   (`loadOfficeRbacView`): gestor, departamentos e cargo de outro escritório
 *   nunca são aceitos, mesmo que já estejam no cadastro global.
 * - Conta ativa em outro escritório: mudar cargo, departamentos, gestor,
 *   permissões ou status → 409. Sem essas mudanças, só nome, e-mail,
 *   telefone, senha, observações e agendável são gravados; o RBAC global e os
 *   vínculos ficam como estão.
 * - Conta só deste escritório: grava o RBAC no `User` e no vínculo ATIVO
 *   deste escritório (escrita dupla). Departamentos adicionais e overrides de
 *   outros escritórios não são tocados. Esta edição é a revisão autorizada:
 *   um vínculo em `REVIEW` (inclusive reativado) volta a `ACTIVE` aqui, e a
 *   auditoria registra o status do vínculo antes e depois.
 * - A trava por pessoa (`lockUserMemberships`) é sempre tomada e a checagem
 *   de conta compartilhada é refeita dentro da transação.
 */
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
  assertActorCanManageRole(actorRole, existing.role);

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

  const view = await loadOfficeRbacView(id, tenantId);
  if (!view) throw new UserRepositoryError("Usuário não encontrado.", 404);
  const rbacChanged =
    (input.jobRoleId ?? null) !== view.jobRoleId ||
    (input.primaryDepartmentId ?? null) !== view.primaryDepartmentId ||
    (input.managerId ?? null) !== view.managerId ||
    !sameIds(input.additionalDepartmentIds, view.additionalDepartmentIds) ||
    (await permissionsDiffer(id, input.permissions));

  if (
    isSelf &&
    rbacChanged &&
    jobRole?.name !== "Administrador" &&
    actorRole === "ADMIN"
  ) {
    throw new UserRepositoryError(
      "Você não pode rebaixar o seu próprio cargo.",
      400,
    );
  }

  await assertUserRelationsInTenant(tenantId, input, {
    managerId: view.managerId,
    departmentIds: [
      ...(view.primaryDepartmentId != null ? [view.primaryDepartmentId] : []),
      ...view.additionalDepartmentIds,
    ],
  });

  const statusChanged = existing.status !== input.status;
  // Status do User é global; em conta compartilhada, cargo, departamentos,
  // gestor e permissões também (até a autorização por escritório).
  const otherOffices = await countOtherActiveMemberships(id, tenantId);
  if (otherOffices > 0 && statusChanged) {
    throw new UserHasOtherMembershipsError(otherOffices);
  }
  if (otherOffices > 0 && rbacChanged) {
    throw new SharedAccountRbacError(otherOffices);
  }

  // Gestor ativo deste escritório (cargo DESTE escritório com users:MANAGE).
  const wasActiveManager =
    existing.status === "ACTIVE" &&
    (await prisma.role.findFirst({
      where: {
        id: existing.roleId ?? -1,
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
  const passwordHash = passwordChanged
    ? await hashPassword(input.password!)
    : null;

  // BUG-002: quem estava desativado (sem vaga) volta a ocupar vaga.
  const reoccupiesSeat =
    SEAT_FREE_USER_STATUSES.includes(existing.status) &&
    !SEAT_FREE_USER_STATUSES.includes(input.status);

  await prisma.$transaction(async (tx) => {
    // Remoção, exclusão e edição da mesma pessoa não competem.
    await lockUserMemberships(tx, id);
    const membership = await tx.tenantMembership.findFirst({
      where: { userId: id, tenantId, active: true },
      select: {
        id: true,
        rbacStatus: true,
        rbacReviewReason: true,
        roleId: true,
      },
    });
    if (!membership) {
      throw new UserRepositoryError("Usuário não encontrado.", 404);
    }
    const others = await countOtherActiveMemberships(id, tenantId, tx);
    if (others > 0 && statusChanged) {
      throw new UserHasOtherMembershipsError(others);
    }
    if (others > 0 && rbacChanged) throw new SharedAccountRbacError(others);
    const writeRbac = others === 0;

    if (reoccupiesSeat) {
      await lockTenantQuota(tx, tenantId, "users");
      await assertUserSeat(tenantId, tx);
    }
    await tx.user.update({
      where: { id },
      data: {
        name: input.name,
        email: input.email.toLowerCase(),
        phone: input.phone ?? null,
        bookable: input.bookable ?? existing.bookable,
        adminNotes: input.adminNotes ?? null,
        ...(writeRbac
          ? {
              role: legacyRole,
              active: input.status === "ACTIVE",
              status: input.status,
              roleId: input.jobRoleId ?? null,
              primaryDepartmentId: input.primaryDepartmentId ?? null,
              managerId: input.managerId ?? null,
            }
          : {}),
        ...(passwordHash ? { passwordHash } : {}),
        // Suspender/desativar revoga sessões abertas imediatamente (Épico 04).
        ...(statusChanged && input.status !== "ACTIVE"
          ? { sessionsInvalidatedAt: new Date() }
          : {}),
      },
    });

    let membershipAfter = membership;
    let detachedOverridesRemoved = 0;
    if (writeRbac) {
      // Escrita dupla no vínculo ATIVO deste escritório.
      await syncMembershipRbac(tx, tenantId, id, {
        roleId: input.jobRoleId ?? null,
        legacyRole,
        primaryDepartmentId: input.primaryDepartmentId ?? null,
        managerUserId: input.managerId ?? null,
      });

      // Só os departamentos adicionais DESTE escritório.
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

      ({ detachedRemoved: detachedOverridesRemoved } =
        await syncUserPermissionOverrides(
          id,
          input.jobRoleId ?? null,
          input.permissions,
          actorId,
          tx,
          membership.id,
        ));
      membershipAfter = await tx.tenantMembership.findUniqueOrThrow({
        where: { id: membership.id },
        select: {
          id: true,
          rbacStatus: true,
          rbacReviewReason: true,
          roleId: true,
        },
      });
    }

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
            role: existing.role,
            status: existing.status,
            roleId: existing.roleId,
            membership: {
              rbacStatus: membership.rbacStatus,
              rbacReviewReason: membership.rbacReviewReason,
              roleId: membership.roleId,
            },
          },
          after: {
            role: writeRbac ? legacyRole : existing.role,
            status: writeRbac ? input.status : existing.status,
            roleId: writeRbac ? (input.jobRoleId ?? null) : existing.roleId,
            membership: {
              rbacStatus: membershipAfter.rbacStatus,
              rbacReviewReason: membershipAfter.rbacReviewReason,
              roleId: membershipAfter.roleId,
            },
          },
          sharedAccount: others > 0,
          rbacWritten: writeRbac,
          // Vínculo em REVIEW (ex.: reativado) liberado por esta edição.
          membershipReviewed: writeRbac && membership.rbacStatus !== "ACTIVE",
          detachedOverridesRemoved,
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
  assertActorCanManageRole(actorRole, await loadTargetRole(id));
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
      { actorId, action: "PASSWORD_RESET", entityType: "User", entityId: id },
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
    select: { passwordHash: true },
  });
  if (!user) throw new UserRepositoryError("Usuário não encontrado.", 404);

  const ok = await verifyPassword(currentPassword, user.passwordHash);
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

export async function revokeUserSessions(
  id: number,
  actorId: number,
  tenantId: string,
  actorRole: string,
): Promise<void> {
  await assertUserInTenant(id, tenantId);
  assertActorCanManageRole(actorRole, await loadTargetRole(id));
  // BUG-022: update + audit na mesma transação.
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: { sessionsInvalidatedAt: new Date() },
    });
    await recordAudit(
      { actorId, action: "SESSIONS_REVOKED", entityType: "User", entityId: id },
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
async function lockUserMemberships(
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
    select: {
      id: true,
      name: true,
      email: true,
      status: true,
      roleId: true,
      role: true,
    },
  });
  if (!user) throw new UserRepositoryError("Usuário não encontrado.", 404);
  assertActorCanManageRole(actorRole, user.role);

  if (id === actorId) {
    throw new UserRepositoryError(
      "Você não pode remover o próprio vínculo com este escritório.",
      400,
    );
  }

  const membership = await prisma.tenantMembership.findFirst({
    where: { userId: id, tenantId, active: true },
    select: { id: true, role: true },
  });
  if (!membership) {
    throw new UserRepositoryError("Usuário não encontrado.", 404);
  }

  // Último gestor ativo neste escritório: a proteção vale na remoção de
  // vínculo (status global pode continuar ACTIVE por causa de outro office).
  if (user.status === "ACTIVE") {
    const managesUsers =
      (await prisma.role.findFirst({
        where: {
          id: user.roleId ?? -1,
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
    await tx.tenantMembership.delete({ where: { id: membership.id } });
    // PR 1A: quem tinha esta pessoa como gestor NESTE escritório fica sem
    // gestor aqui (os outros escritórios não mudam). Hotfix: os overrides do
    // vínculo removido NÃO são apagados — a FK é SET NULL e o banco marca
    // `detachedAt` (trigger). O DENY continua restringindo na leitura de hoje
    // e o ALLOW desvinculado nunca mais concede (`EFFECTIVE_OVERRIDE_WHERE`).
    await tx.tenantMembership.updateMany({
      where: { tenantId, managerUserId: id },
      data: { managerUserId: null },
    });
    await recordAudit(
      {
        actorId,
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
    select: {
      id: true,
      name: true,
      email: true,
      status: true,
      roleId: true,
      role: true,
    },
  });
  if (!user) throw new UserRepositoryError("Usuário não encontrado.", 404);
  assertActorCanManageRole(actorRole, user.role);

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
