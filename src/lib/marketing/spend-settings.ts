import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { META_SPEND_IN_FINANCE_SETTING } from "./spend-contract";

/** "O gasto da Meta já está lançado no Financeiro" — padrão: não. */
export async function getMetaSpendInFinance(
  tenantId: string,
): Promise<boolean> {
  const row = await prisma.setting.findFirst({
    where: { tenantId, key: META_SPEND_IN_FINANCE_SETTING },
    select: { value: true },
  });
  return row?.value === "true";
}

export async function setMetaSpendInFinance(
  tenantId: string,
  value: boolean,
  actorId: number,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.setting.findFirst({
      where: { tenantId, key: META_SPEND_IN_FINANCE_SETTING },
      select: { id: true, value: true },
    });
    const previous = existing?.value === "true";
    if (existing) {
      await tx.setting.update({
        where: { id: existing.id },
        data: { value: String(value) },
      });
    } else {
      await tx.setting.create({
        data: {
          tenantId,
          key: META_SPEND_IN_FINANCE_SETTING,
          value: String(value),
        },
      });
    }
    await recordAudit(
      {
        actorId,
        tenantId,
        action: "UPDATE",
        entityType: "Setting",
        entityId: META_SPEND_IN_FINANCE_SETTING,
        changes: { from: previous, to: value },
      },
      tx,
    );
    return value;
  });
}
