/**
 * PR 1B — escolha do escritório ativo, numa regra só para `getCurrentUser`
 * (auth.ts) e `resolveTenantContext` (tenant/context.ts). Os dois precisam
 * chegar ao MESMO escritório: o papel e as permissões de `CurrentUser` valem
 * só nele.
 *
 * - 0 vínculos ativos → nenhum;
 * - 1 vínculo ativo → ele;
 * - 2+ → o do cookie `active_tenant_id`, só se for um vínculo REAL da pessoa;
 *   sem cookie válido, seleção pendente.
 *
 * O cookie é só uma dica: nunca escolhe um escritório sem vínculo ativo.
 */
import { cookies } from "next/headers";

export const ACTIVE_TENANT_COOKIE = "active_tenant_id";

export type MembershipChoice<T> =
  | { kind: "one"; membership: T }
  | { kind: "none" }
  | { kind: "selection"; memberships: T[] };

export function chooseActiveMembership<T extends { tenantId: string }>(
  memberships: T[],
  hint: string | null | undefined,
): MembershipChoice<T> {
  if (memberships.length === 0) return { kind: "none" };
  if (memberships.length === 1) {
    return { kind: "one", membership: memberships[0] };
  }
  const match = hint ? memberships.find((m) => m.tenantId === hint) : undefined;
  return match
    ? { kind: "one", membership: match }
    : { kind: "selection", memberships };
}

/** Cookie de escritório ativo; `undefined` fora de uma requisição. */
export async function readActiveTenantHint(): Promise<string | undefined> {
  try {
    return (await cookies()).get(ACTIVE_TENANT_COOKIE)?.value;
  } catch {
    return undefined;
  }
}
