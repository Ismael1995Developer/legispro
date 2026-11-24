import type { PrismaClient } from "@prisma/client";

/**
 * Feature-048.6 (LeadForge): acesso do escritório decidido pela LeadForge.
 *
 * A LeadForge manda `access` na ponte (`provision`):
 * - `active`: libera;
 * - `suspended_refund`: houve reembolso e não houve nova contratação;
 * - `awaiting_payment`: escritório criado sem período de teste que ainda não
 *   pagou.
 * O LegisPro só APLICA: grava `Tenant.accessBlock` e barra o login e a sessão.
 * Nada é apagado. É coluna à parte do `status` (ACTIVE/SUSPENDED/CANCELED), que
 * continua sendo decisão do Master do LegisPro: o sync não reativa quem o
 * Master suspendeu, e a suspensão do Master não depende do pagamento.
 */

export const ACCESS_VALUES = [
  "active",
  "awaiting_payment",
  "suspended_refund",
] as const;
export type AccessValue = (typeof ACCESS_VALUES)[number];

export type AccessBlock = "refund" | "awaiting_payment";

export function parseAccess(value: unknown): AccessValue | null {
  return typeof value === "string" &&
    (ACCESS_VALUES as readonly string[]).includes(value)
    ? (value as AccessValue)
    : null;
}

export function blockOf(access: AccessValue): AccessBlock | null {
  if (access === "suspended_refund") return "refund";
  if (access === "awaiting_payment") return "awaiting_payment";
  return null;
}

export const BLOCK_CODE: Record<AccessBlock, string> = {
  refund: "ACCOUNT_SUSPENDED_REFUND",
  awaiting_payment: "AWAITING_PAYMENT",
};

/** Texto mostrado no login. Não revela dado nenhum do escritório. */
export const BLOCK_MESSAGE: Record<AccessBlock, string> = {
  refund:
    "Conta suspensa. O reembolso foi concluído; seus dados estão preservados. Para voltar a usar, contrate um plano.",
  awaiting_payment: "Conclua a contratação do plano para começar a usar.",
};

export async function applyTenantAccess(
  prisma: Pick<PrismaClient, "tenant">,
  tenantId: string,
  access: AccessValue,
): Promise<void> {
  await prisma.tenant.updateMany({
    where: { id: tenantId },
    data: { accessBlock: blockOf(access) },
  });
}

/**
 * Bloqueio que vale para a PESSOA: só quando ela tem ao menos um escritório
 * ativo e TODOS estão bloqueados. Quem também pertence a um escritório liberado
 * entra normalmente (e usa o escritório liberado). Falha de leitura não
 * tranca ninguém: devolve `null`.
 */
export async function accessBlockForUser(
  prisma: Pick<PrismaClient, "tenantMembership">,
  userId: number,
): Promise<AccessBlock | null> {
  try {
    const memberships = await prisma.tenantMembership.findMany({
      where: { userId, active: true },
      select: { tenant: { select: { accessBlock: true } } },
    });
    if (memberships.length === 0) return null;
    const blocks = memberships.map((m) => m.tenant.accessBlock);
    if (blocks.some((b) => b === null || b === undefined)) return null;
    const first = blocks[0] as string;
    return first === "refund" || first === "awaiting_payment" ? first : null;
  } catch {
    return null;
  }
}
