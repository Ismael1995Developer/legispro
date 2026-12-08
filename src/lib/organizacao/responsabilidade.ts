/**
 * A5.1A — responsabilidade de clientes e processos: cadastro e transferência.
 *
 * Cadastro: o departamento informado (validado) ou a sugestão — o
 * departamento do usuário, senão o principal. Origem MANUAL.
 *
 * Transferência (individual ou em lote): quem age precisa de `EDIT` no
 * recurso e de escopo sobre CADA registro ANTES da troca. Lote é tudo ou
 * nada. Destino validado no servidor (departamento ativo do escritório;
 * responsável ativo, do escritório e com acesso ao recurso). Cada registro
 * alterado gera auditoria com o antes e o depois. Trocar o departamento do
 * cliente NUNCA move os processos dele.
 */

import { prisma } from "@/lib/prisma";
import type { DbClient } from "@/lib/db-transaction";
import { runInTransaction } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import type { PermissionScope } from "@/lib/permissions/catalog";
import {
  isRecordInScope,
  type ScopeContext,
} from "@/lib/permissions/scope-filters";
import { can } from "@/lib/permissions/engine";
import {
  actorPermissions,
  type TenantActor,
} from "@/lib/permissions/repository";
import {
  OrganizationError,
  assertDepartmentInTenant,
  assertEligibleResponsible,
  resolveDepartmentForWrite,
  type ResponsibilityResource,
} from "./departamentos";

/** Teto do lote de transferência. */
export const TRANSFER_BATCH_LIMIT = 200;

/** Administrador, ou edição de clientes E processos com escopo "Todos". */
export async function canTransferEverything(
  user: TenantActor,
): Promise<boolean> {
  if (!user.tenantId) return false;
  if (user.role === "ADMIN") return true;
  const perms = await actorPermissions(user);
  return (
    can(perms, "clients", "EDIT")?.scope === "ALL" &&
    can(perms, "processes", "EDIT")?.scope === "ALL"
  );
}

/** Campos de responsabilidade para um cadastro novo. */
export async function responsibilityForCreate(
  db: DbClient,
  tenantId: string,
  actorId: number,
  resource: ResponsibilityResource,
  input: { departmentId?: number | null; responsibleLawyerId?: number | null },
): Promise<{
  departmentId: number;
  departmentSource: "MANUAL";
  responsibleLawyerId: number | null;
}> {
  const departmentId = await resolveDepartmentForWrite(
    db,
    tenantId,
    actorId,
    input.departmentId,
  );
  await assertEligibleResponsible(
    db,
    tenantId,
    resource,
    input.responsibleLawyerId,
  );
  return {
    departmentId,
    departmentSource: "MANUAL",
    responsibleLawyerId: input.responsibleLawyerId ?? null,
  };
}

export interface TransferInput {
  resource: ResponsibilityResource;
  tenantId: string;
  ids: number[];
  /** Novo departamento (omitido = não muda). */
  departmentId?: number;
  /** Novo responsável; `null` tira o responsável; omitido = não muda. */
  responsibleLawyerId?: number | null;
  actor: { id: number; scope: PermissionScope; scopeCtx: ScopeContext };
}

interface Row {
  id: number;
  responsibleLawyerId: number | null;
  departmentId: number | null;
  departmentSource: string | null;
}

async function loadRows(
  db: DbClient,
  resource: ResponsibilityResource,
  tenantId: string,
  ids: number[],
): Promise<Row[]> {
  const select = {
    id: true,
    responsibleLawyerId: true,
    departmentId: true,
    departmentSource: true,
  } as const;
  return resource === "clients"
    ? db.client.findMany({ where: { tenantId, id: { in: ids } }, select })
    : db.process.findMany({ where: { tenantId, id: { in: ids } }, select });
}

/**
 * Transfere departamento e/ou responsável. Devolve quantos registros mudaram.
 * Erros: 400 (entrada/destino inválido), 404 (registro fora do escritório),
 * 403 (registro fora do escopo de quem age).
 */
export async function transferResponsibility(
  input: TransferInput,
  db: DbClient = prisma,
): Promise<{ changed: number }> {
  const ids = [...new Set(input.ids)];
  if (!ids.length)
    throw new OrganizationError("Selecione ao menos um registro.");
  if (ids.length > TRANSFER_BATCH_LIMIT) {
    throw new OrganizationError(
      `Transfira no máximo ${TRANSFER_BATCH_LIMIT} registros por vez.`,
    );
  }
  const changesDepartment = input.departmentId !== undefined;
  const changesResponsible = input.responsibleLawyerId !== undefined;
  if (!changesDepartment && !changesResponsible) {
    throw new OrganizationError("Informe o departamento ou o responsável.");
  }

  const rows = await loadRows(db, input.resource, input.tenantId, ids);
  if (rows.length !== ids.length) {
    throw new OrganizationError("Registro não encontrado.", 404);
  }
  for (const row of rows) {
    if (!isRecordInScope(input.actor.scope, row, input.actor.scopeCtx)) {
      throw new OrganizationError(
        "Você não tem permissão sobre um dos registros selecionados.",
        403,
      );
    }
  }
  if (changesDepartment) {
    await assertDepartmentInTenant(db, input.tenantId, input.departmentId!);
  }
  if (changesResponsible) {
    await assertEligibleResponsible(
      db,
      input.tenantId,
      input.resource,
      input.responsibleLawyerId,
    );
  }

  const entityType = input.resource === "clients" ? "Client" : "Process";
  const action =
    input.resource === "clients" ? "CLIENT_TRANSFERRED" : "PROCESS_TRANSFERRED";

  return runInTransaction(db, async (tx) => {
    let changed = 0;
    for (const row of rows) {
      const data: {
        departmentId?: number;
        departmentSource?: string;
        responsibleLawyerId?: number | null;
      } = {};
      if (
        changesDepartment &&
        (row.departmentId !== input.departmentId ||
          row.departmentSource !== "MANUAL")
      ) {
        data.departmentId = input.departmentId!;
        data.departmentSource = "MANUAL";
      }
      if (
        changesResponsible &&
        row.responsibleLawyerId !== (input.responsibleLawyerId ?? null)
      ) {
        data.responsibleLawyerId = input.responsibleLawyerId ?? null;
      }
      if (!Object.keys(data).length) continue;
      // Troca condicional: se alguém mudou o registro no meio, não sobrescreve.
      const where = {
        id: row.id,
        tenantId: input.tenantId,
        departmentId: row.departmentId,
        responsibleLawyerId: row.responsibleLawyerId,
      };
      const result =
        input.resource === "clients"
          ? await tx.client.updateMany({ where, data })
          : await tx.process.updateMany({ where, data });
      if (result.count !== 1) {
        throw new OrganizationError(
          "Um dos registros mudou enquanto você transferia. Atualize e tente de novo.",
          409,
        );
      }
      await recordAudit(
        {
          actorId: input.actor.id,
          tenantId: input.tenantId,
          action,
          entityType,
          entityId: row.id,
          changes: {
            before: {
              departmentId: row.departmentId,
              departmentSource: row.departmentSource,
              responsibleLawyerId: row.responsibleLawyerId,
            },
            after: {
              departmentId: data.departmentId ?? row.departmentId,
              departmentSource: data.departmentSource ?? row.departmentSource,
              responsibleLawyerId:
                "responsibleLawyerId" in data
                  ? data.responsibleLawyerId
                  : row.responsibleLawyerId,
            },
            batch: rows.length > 1,
          },
        },
        tx,
      );
      changed++;
    }
    return { changed };
  });
}
