/**
 * SEC-003 (Fase 2.1) — listagens da Agenda e do Kanban só mostram o
 * responsável que tem vínculo ATIVO com o escritório. A escrita já recusa
 * usuário de fora (agenda, prazos, audiências); isto cobre vínculos antigos,
 * gravados antes da correção, sem mexer nos includes de cada consulta: uma
 * única consulta de membership por listagem.
 *
 * Item sem vínculo fica com `responsibleId` e `responsibleName` nulos (como
 * um item sem responsável). Item sem `responsibleId` (agendamento, cujo nome
 * vem do próprio registro; evento do Google) passa intacto.
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type Db = PrismaClient | Prisma.TransactionClient;

function responsibleIdOf(item: unknown): number | null {
  if (!item || typeof item !== "object" || !("responsibleId" in item)) {
    return null;
  }
  const id = (item as { responsibleId: unknown }).responsibleId;
  return typeof id === "number" ? id : null;
}

export async function hideForeignResponsibles<T>(
  tenantId: string,
  items: T[],
  db: Db = prisma,
): Promise<T[]> {
  const ids = [
    ...new Set(
      items.map(responsibleIdOf).filter((id): id is number => id !== null),
    ),
  ];
  if (ids.length === 0) return items;

  const members = await db.tenantMembership.findMany({
    where: { tenantId, active: true, userId: { in: ids } },
    select: { userId: true },
  });
  const allowed = new Set(members.map((m) => m.userId));
  if (allowed.size === ids.length) return items;

  return items.map((item) => {
    const id = responsibleIdOf(item);
    return id !== null && !allowed.has(id)
      ? { ...item, responsibleId: null, responsibleName: null }
      : item;
  });
}
