/**
 * CRUD de Departamentos (Épico 14/15). Desativar continua disponível e é o
 * caminho mais seguro (preserva o vínculo histórico dos usuários);
 * `deleteDepartment()` faz a exclusão física de verdade, exigindo que o
 * departamento não esteja em uso — ver as guardas nela.
 */
import { HUMAN_ONLY } from "@/lib/permissions/agent-policy";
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

/**
 * PR 1B — o gestor do departamento precisa ter vínculo ativo NESTE
 * escritório. Antes, qualquer id de pessoa era aceito, e o nome dela
 * (de outro escritório) aparecia na lista de departamentos. Só o que muda é
 * conferido, para um dado legado não impedir salvar outra coisa.
 */
async function assertDepartmentManagerInTenant(
  tenantId: string,
  managerId: number | null | undefined,
  unchanged: number | null = null,
): Promise<void> {
  if (!managerId || managerId === unchanged) return;
  const member = await prisma.tenantMembership.findFirst({
    where: { userId: managerId, tenantId, active: true, user: HUMAN_ONLY },
    select: { id: true },
  });
  if (!member) throw new DepartmentError("Gestor não encontrado.", 400);
}

const include = {
  manager: { select: { name: true } },
  _count: {
    select: {
      // PR 1B: departamento principal é do VÍNCULO deste escritório.
      primaryMemberships: true,
      memberships: true,
      clients: true,
      processes: true,
    },
  },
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
    isPrimary: row.isPrimary,
    userCount: row._count.primaryMemberships,
    clientCount: row._count.clients,
    processCount: row._count.processes,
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
): Promise<{ id: number; name: string; isPrimary: boolean }[]> {
  return prisma.department.findMany({
    where: { isActive: true, tenantId },
    select: { id: true, name: true, isPrimary: true },
    orderBy: [{ isPrimary: "desc" }, { name: "asc" }],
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

  await assertDepartmentManagerInTenant(tenantId, input.managerId);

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
  // A5.1A: o principal não pode ser desativado (sempre há um ativo).
  if (existing.isPrimary && input.isActive === false) {
    throw new DepartmentError(
      "Este é o departamento principal. Escolha outro como principal antes de desativá-lo.",
      409,
    );
  }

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

  await assertDepartmentManagerInTenant(
    tenantId,
    input.managerId,
    existing.managerId,
  );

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
  /** A5.1A: departamento que recebe os clientes e processos vinculados.
   * Só quem pode transferir tudo (quem chama confere) informa. */
  reallocateTo?: number,
): Promise<void> {
  const department = await prisma.department.findFirst({
    where: { id, tenantId },
    include,
  });
  if (!department)
    throw new DepartmentError("Departamento não encontrado.", 404);
  if (department.isPrimary) {
    throw new DepartmentError(
      "Este é o departamento principal. Escolha outro como principal antes de excluí-lo.",
      409,
    );
  }

  const inUse =
    department._count.primaryMemberships + department._count.memberships;
  if (inUse > 0) {
    throw new DepartmentError(
      `Este departamento ainda tem ${inUse} usuário(s) vinculado(s). Mova essas pessoas para outro departamento antes de excluir, ou apenas desative-o.`,
      409,
    );
  }

  const linked = department._count.clients + department._count.processes;
  if (linked > 0 && reallocateTo === undefined) {
    throw new DepartmentError(
      `Este departamento é responsável por ${department._count.clients} cliente(s) e ${department._count.processes} processo(s). Escolha para qual departamento eles vão antes de excluir.`,
      409,
    );
  }
  if (linked > 0) {
    if (reallocateTo === id) {
      throw new DepartmentError("Escolha outro departamento.", 400);
    }
    const target = await prisma.department.findFirst({
      where: { id: reallocateTo, tenantId, isActive: true },
      select: { id: true },
    });
    if (!target) {
      throw new DepartmentError(
        "Departamento de destino inválido ou inativo.",
        400,
      );
    }
  }

  // BUG-022: delete e audit na mesma transação — antes o audit rodava ANTES
  // do delete; se o delete falhasse depois, sobrava um log de exclusão de
  // um departamento que continuava existindo (audit fantasma).
  await prisma.$transaction(async (tx) => {
    if (linked > 0 && reallocateTo !== undefined) {
      // Realocação explícita: vira escolha de pessoa (MANUAL).
      const clients = await tx.client.updateMany({
        where: { tenantId, departmentId: id },
        data: { departmentId: reallocateTo, departmentSource: "MANUAL" },
      });
      const processes = await tx.process.updateMany({
        where: { tenantId, departmentId: id },
        data: { departmentId: reallocateTo, departmentSource: "MANUAL" },
      });
      await recordAudit(
        {
          actorId,
          tenantId,
          action: "DEPARTMENT_REALLOCATED",
          entityType: "Department",
          entityId: id,
          changes: {
            to: reallocateTo,
            clients: clients.count,
            processes: processes.count,
          },
        },
        tx,
      );
    }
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
