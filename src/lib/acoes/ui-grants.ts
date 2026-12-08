/**
 * A5.1C — o que a tela de Ações mostra (Nova ação, arrastar, mover).
 * É só apresentação: cada rota confere a permissão de novo e recusa.
 */
import { getSupportContext } from "@/lib/auth";
import { can } from "@/lib/permissions/engine";
import {
  actorPermissions,
  type TenantActor,
} from "@/lib/permissions/repository";

export interface ActionUiGrants {
  canCreate: boolean;
  canEdit: boolean;
}

export async function actionUiGrants(
  user: TenantActor,
): Promise<ActionUiGrants> {
  // Suporte e demonstração são somente leitura: `requirePermission` recusa
  // toda escrita, então os botões nem aparecem.
  const support = await getSupportContext().catch(() => null);
  if (support) return { canCreate: false, canEdit: false };
  if (!user.tenantId) return { canCreate: false, canEdit: false };
  if (user.role === "ADMIN") return { canCreate: true, canEdit: true };
  const permissions = await actorPermissions(user);
  return {
    canCreate: !!can(permissions, "actions", "CREATE"),
    canEdit: !!can(permissions, "actions", "EDIT"),
  };
}
