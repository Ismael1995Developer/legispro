/**
 * A5.1B — ação ligada a processo: a permissão da AÇÃO não abre um processo
 * protegido. Além do escopo da ação (responsável), quem vê a ação precisa
 * ver o processo dela (`processes:VIEW` + escopo). Ação sem processo segue
 * só a própria regra.
 */
import { prisma } from "@/lib/prisma";
import { can } from "@/lib/permissions/engine";
import {
  getEffectivePermissions,
  scopeContextFor,
} from "@/lib/permissions/repository";
import type { PermissionScope } from "@/lib/permissions/catalog";
import {
  isRecordInScope,
  type ScopeContext,
} from "@/lib/permissions/scope-filters";

export interface ProcessGrant {
  scope: PermissionScope;
  ctx: ScopeContext;
}

/** `processes:VIEW` de quem age (ADMIN = ALL); `null` = sem acesso. */
export async function processGrantFor(user: {
  id: number;
  role: string;
}): Promise<ProcessGrant | null> {
  const scope: PermissionScope | null =
    user.role === "ADMIN"
      ? "ALL"
      : (can(await getEffectivePermissions(user.id), "processes", "VIEW")
          ?.scope ?? null);
  return scope ? { scope, ctx: await scopeContextFor(user.id, scope) } : null;
}

export async function actionProcessVisible(
  user: { id: number; role: string },
  processId: number | null | undefined,
  tenantId: string,
): Promise<boolean> {
  if (processId == null) return true;
  const grant = await processGrantFor(user);
  if (!grant) return false;
  if (grant.scope === "ALL") return true;
  const process = await prisma.process.findFirst({
    where: { id: processId, tenantId },
    select: {
      responsibleLawyerId: true,
      departmentId: true,
      departmentSource: true,
    },
  });
  return !!process && isRecordInScope(grant.scope, process, grant.ctx);
}
