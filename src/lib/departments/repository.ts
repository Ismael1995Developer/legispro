/**
 * CRUD de Departamentos (Épico 14/15). Desativar continua disponível e é o
 * caminho mais seguro (preserva o vínculo histórico dos usuários);
 * `deleteDepartment()` faz a exclusão física de verdade, exigindo que o
 * departamento não esteja em uso — ver as guardas nela.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import type {
  CreateDepartmentInput,
  UpdateDepartmentInput,
} from "./validation";
import type { DepartmentDTO } from "./types";

export class DepartmentError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const include = {
  manager: { select: { name: true } },
  _count: { select: { primaryUsers: true, memberships: true } },
} satisfies Prisma.DepartmentInclude;

type DepartmentWithRelations = Prisma.DepartmentGetPayload<{
  include: typeof include;
}>;

function toDTO(row: DepartmentWithRelations): DepartmentDTO {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    description: row.description,
    managerId: row.managerId,
    managerName: row.manager?.name ?? null,
    isActive: row.isActive,
    userCount: row._count.primaryUsers,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listDepartments(
  tenantId: string,
): Promise<DepartmentDTO[]> {
  const rows = await prisma.department.findMany({
    where: { tenantId },
    include,
    orderBy: { name: "asc" },
  });
  return rows.map(toDTO);
}

/** Só departamentos ativos — para selects de formulário. */
export async function listActiveDepartmentOptions(
  tenantId: string,
): Promise<{ id: number; name: string }[]> {
  return prisma.department.findMany({
    where: { isActive: true, tenantId },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

export async function getDepartment(
  id: number,
  tenantId: string,
): Promise<DepartmentDTO | null> {
  const row = await prisma.department.findFirst({
    where: { id, tenantId },
    include,
  });
  return row ? toDTO(row) : null;
}

export async function createDepartment(
  input: CreateDepartmentInput,
  actorId: number,
  tenantId: string,
): Promise<DepartmentDTO> {
  const existing = await prisma.department.findFirst({
    where: { tenantId, OR: [{ name: input.name }, { code: input.code }] },
  });
  if (existing) {
    throw new DepartmentError(
      "Já existe um departamento com este nome ou código.",
      409,
    );
  }

  // BUG-022: create + audit na mesma transação.
  const row = await prisma.$transaction(async (tx) => {
    const created = await tx.department.create({
      data: {
        tenantId,
        name: input.name,
        code: input.code,
        description: input.description ?? null,
        managerId: input.managerId ?? null,
        isActive: input.isActive ?? true,
        createdById: actorId,
      },
      include,
    });
    await recordAudit(
      {
        actorId,
        action: "DEPARTMENT_CREATED",
        entityType: "Department",
        entityId: created.id,
        changes: { name: created.name, code: created.code },
      },
      tx,
    );
    return created;
  });
  return toDTO(row);
}

export async function updateDepartment(
  id: number,
  input: UpdateDepartmentInput,
  actorId: number,
  tenantId: string,
): Promise<DepartmentDTO> {
  const existing = await prisma.department.findFirst({
    where: { id, tenantId },
  });
  if (!existing) throw new DepartmentError("Departamento não encontrado.", 404);

  const conflict = await prisma.department.findFirst({
    where: {
      id: { not: id },
      tenantId,
      OR: [{ name: input.name }, { code: input.code }],
    },
  });
  if (conflict) {
    throw new DepartmentError(
      "Já existe um departamento com este nome ou código.",
      409,
    );
  }

  // BUG-022: update + audit na mesma transação.
  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.department.update({
      where: { id },
      data: {
        name: input.name,
        code: input.code,
        description: input.description ?? null,
        managerId: input.managerId ?? null,
        isActive: input.isActive ?? existing.isActive,
      },
      include,
    });
    await recordAudit(
      {
        actorId,
        action: "DEPARTMENT_CHANGED",
        entityType: "Department",
        entityId: id,
        changes: {
          before: {
            name: existing.name,
            isActive: existing.isActive,
            managerId: existing.managerId,
          },
          after: {
            name: updated.name,
            isActive: updated.isActive,
            managerId: updated.managerId,
          },
        },
      },
      tx,
    );
    return updated;
  });
  return toDTO(row);
}

/**
 * Exclusão FÍSICA (irreversível). Só permitida enquanto o departamento não
 * estiver em uso: `User.primaryDepartmentId` é `SetNull` e `UserDepartment`
 * é `Cascade`, ou seja, o Postgres deixaria o delete passar e apenas
 * desvincularia todo mundo em silêncio — daí a checagem explícita aqui, para
 * o admin decidir conscientemente (mover as pessoas antes, ou só desativar).
 */
export async function deleteDepartment(
  id: number,
  actorId: number,
  tenantId: string,
): Promise<void> {
  const department = await prisma.department.findFirst({
    where: { id, tenantId },
    include,
  });
  if (!department)
    throw new DepartmentError("Departamento não encontrado.", 404);

  const inUse = department._count.primaryUsers + department._count.memberships;
  if (inUse > 0) {
    throw new DepartmentError(
      `Este departamento ainda tem ${inUse} usuário(s) vinculado(s). Mova essas pessoas para outro departamento antes de excluir, ou apenas desative-o.`,
      409,
    );
  }

  // BUG-022: delete e audit na mesma transação — antes o audit rodava ANTES
  // do delete; se o delete falhasse depois, sobrava um log de exclusão de
  // um departamento que continuava existindo (audit fantasma).
  await prisma.$transaction(async (tx) => {
    await tx.department.delete({ where: { id } });
    await recordAudit(
      {
        actorId,
        action: "DEPARTMENT_DELETED",
        entityType: "Department",
        entityId: id,
        changes: { name: department.name, code: department.code },
      },
      tx,
    );
  });
}
