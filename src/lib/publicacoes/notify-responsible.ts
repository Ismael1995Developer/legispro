/**
 * Aviso ao advogado RESPONSÁVEL quando chega publicação do seu processo
 * (Feature-058.8).
 *
 * Etapa 3C (A5): o aviso passou do lembrete (`EntityReminder`, sino de
 * Lembretes) para a Central de notificações, na categoria "Publicações
 * judiciais", gravada no próprio LegisPro (`LegalNotification`). A decisão da
 * 058.8 continua valendo: o aviso de processo é do LegisPro, não da LeadForge.
 * Um canal só, para não avisar duas vezes. Os lembretes já criados ficam como
 * estão.
 *
 * Regras (as mesmas, agora em `@/lib/notificacoes/juridicas`):
 * - só avisa se o processo tem advogado responsável ATIVO no mesmo escritório
 *   e com acesso a processos;
 * - idempotente por publicação (`publication:<id>`): reprocessar não duplica;
 * - efeito secundário: NUNCA lança e não derruba o sync de publicações;
 * - o texto da publicação NÃO entra no aviso: só o número do processo e a
 *   data; comunicação sigilosa não mostra nada além do aviso;
 * - publicação antiga (retroativo, redistribuição) não avisa.
 */

import { prisma } from "@/lib/prisma";
import type { DbClient } from "@/lib/db-transaction";
import {
  notifyNewPublication,
  type PublicationForNotice,
} from "@/lib/notificacoes/juridicas";

export type { PublicationForNotice };

/** Devolve `true` se um aviso novo foi criado. */
export async function notifyResponsibleOfPublication(
  pub: PublicationForNotice,
  db: DbClient = prisma,
  now: Date = new Date(),
): Promise<boolean> {
  return (await notifyNewPublication(pub, db, now)) > 0;
}
