/**
 * Aviso ao advogado RESPONSÁVEL quando chega publicação do seu processo
 * (Feature-058.8, decisão do dono: o aviso de processo é do próprio LegisPro,
 * não da central de notificações — essa fica só para administrador).
 *
 * Reaproveita o lembrete genérico (`EntityReminder`): ele aparece no sino de
 * Lembretes do responsável. Regras:
 * - só avisa se o processo tem advogado responsável ATIVO no mesmo escritório;
 * - idempotente por publicação: o lembrete leva `pub:<id>` na descrição e a
 *   busca por ele impede repetir (reprocessar o sync não duplica);
 * - efeito secundário: NUNCA lança e não derruba o sync de publicações;
 * - o texto da publicação NÃO entra no aviso (pode ter dado pessoal): só o
 *   número do processo, o tipo e a data.
 */

import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createReminder } from "@/lib/reminders/repository";

type Db = PrismaClient | Prisma.TransactionClient;

export interface PublicationForNotice {
  id: number;
  tenantId: string;
  processId: number | null;
  availableAt: Date;
}

export const PUBLICATION_MARK = (id: number) => `pub:${id}`;

const dateBr = (d: Date) =>
  d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

/** Devolve `true` se um lembrete novo foi criado. */
export async function notifyResponsibleOfPublication(
  pub: PublicationForNotice,
  db: Db = prisma,
  now: Date = new Date(),
): Promise<boolean> {
  try {
    if (!pub.processId) return false;
    const process = await db.process.findFirst({
      where: { id: pub.processId, tenantId: pub.tenantId },
      select: { id: true, processNumber: true, responsibleLawyerId: true },
    });
    if (!process?.responsibleLawyerId) return false;

    const member = await db.tenantMembership.findFirst({
      where: {
        tenantId: pub.tenantId,
        userId: process.responsibleLawyerId,
        active: true,
      },
      select: { id: true },
    });
    if (!member) return false;

    const mark = PUBLICATION_MARK(pub.id);
    const already = await db.entityReminder.findFirst({
      where: {
        tenantId: pub.tenantId,
        targetType: "PROCESS",
        targetId: process.id,
        assignedUserId: process.responsibleLawyerId,
        description: { contains: mark },
      },
      select: { id: true },
    });
    if (already) return false;

    await createReminder(
      {
        targetType: "PROCESS",
        targetId: process.id,
        title: process.processNumber
          ? `Nova publicação no processo ${process.processNumber}`
          : "Nova publicação em um processo seu",
        description: `Publicação disponibilizada em ${dateBr(pub.availableAt)}. Abra o processo para conferir. (${mark})`,
        assignedUserId: process.responsibleLawyerId,
        dueAt: now.toISOString(),
      },
      pub.tenantId,
      null,
      db,
    );
    return true;
  } catch {
    // O sync de publicações segue; o aviso é só um efeito secundário.
    return false;
  }
}
