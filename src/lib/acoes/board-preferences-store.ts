/**
 * A5.1C — leitura e gravação da preferência do quadro (servidor).
 *
 * A gravação é UM `UPDATE` atômico em `jsonb`: troca só
 * `actionsBoard.<tenantId>` e preserva o resto do JSON (preferências do
 * dashboard e de outros escritórios), mesmo com duas abas salvando juntas.
 */
import { prisma } from "@/lib/prisma";
import type { DbClient } from "@/lib/db-transaction";
import {
  readActionBoardPreferences,
  type ActionBoardPreferences,
  type ActionBoardPreferencesPatch,
} from "./board-preferences";

export async function getActionBoardPreferences(
  userId: number,
  tenantId: string,
  db: DbClient = prisma,
): Promise<ActionBoardPreferences> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { dashboardPreferences: true },
  });
  return readActionBoardPreferences(user?.dashboardPreferences, tenantId);
}

export async function saveActionBoardPreferences(
  userId: number,
  tenantId: string,
  patch: ActionBoardPreferencesPatch,
  db: DbClient = prisma,
): Promise<ActionBoardPreferences> {
  const current = await getActionBoardPreferences(userId, tenantId, db);
  const next: ActionBoardPreferences = { ...current, ...patch };
  const value = JSON.stringify(next);
  await db.$executeRaw`
    UPDATE "User"
    SET "dashboardPreferences" = jsonb_set(
      CASE WHEN jsonb_typeof("dashboardPreferences") = 'object'
        THEN "dashboardPreferences" ELSE '{}'::jsonb END,
      '{actionsBoard}',
      (CASE WHEN jsonb_typeof("dashboardPreferences"->'actionsBoard') = 'object'
        THEN "dashboardPreferences"->'actionsBoard' ELSE '{}'::jsonb END)
        || jsonb_build_object(${tenantId}::text, ${value}::jsonb),
      true
    )
    WHERE "id" = ${userId}`;
  return next;
}
