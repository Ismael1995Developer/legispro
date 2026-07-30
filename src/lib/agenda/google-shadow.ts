/**
 * "Sombra" local (AgendaEvent, origin=GOOGLE) de eventos nativos do Google
 * Agenda — permite anexar categoria/responsável/lembretes a um evento que o
 * sistema não criou. Título/horário/local são sempre atualizados a partir do
 * Google (fonte de verdade para eventos que não pertencem ao sistema);
 * status/prioridade/responsável/participantes/observações são geridos aqui
 * dentro e nunca sobrescritos pelo sync. A categoria só é reclassificada
 * automaticamente enquanto `categorySource` for AUTO — uma correção manual
 * (`categorySource=MANUAL`) nunca é sobrescrita num resync futuro.
 *
 * Nunca dispara notificação (evita disparo em massa na importação inicial de
 * um histórico grande do Google) e nunca empurra de volta para o Google
 * (essas linhas não pertencem ao sistema — ver 404/410 em `google.ts`, que só
 * se aplica a registros que o sistema efetivamente publicou).
 */

import { prisma } from "@/lib/prisma";
import type { GoogleCalendarEvent } from "@/lib/integracoes/google";
import { classifyGoogleEvent } from "./classify-google-event";
import { agendaEventInclude } from "./repository-shared";

export interface ExistingShadow {
  id: number;
  googleEventId: string | null;
  categorySource: string;
  category: string;
}

/**
 * Decide a categoria/origem da classificação numa sombra nova ou existente.
 * Função pura (sem I/O) — isolada só para poder testar a regra "categoria
 * manual nunca é sobrescrita num resync" sem precisar de banco de dados.
 */
export function resolveShadowCategory(
  event: { title: string; description: string | null },
  existing: ExistingShadow | undefined,
): { category: string; categorySource: "AUTO" | "MANUAL" } {
  if (existing?.categorySource === "MANUAL") {
    return { category: existing.category, categorySource: "MANUAL" };
  }
  return {
    category: classifyGoogleEvent({
      title: event.title,
      description: event.description,
    }),
    categorySource: "AUTO",
  };
}

/** Tenta relacionar o organizador do evento a um usuário ativo pelo e-mail. */
async function matchResponsibleByEmail(
  email: string | null,
): Promise<number | null> {
  if (!email) return null;
  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" }, active: true },
    select: { id: true },
  });
  return user?.id ?? null;
}

/** Cria ou atualiza a linha-sombra de um evento externo do Google. */
export async function upsertGoogleShadow(
  event: GoogleCalendarEvent,
  calendarId: string,
  existing: ExistingShadow | undefined,
) {
  const { category, categorySource } = resolveShadowCategory(event, existing);

  const sharedData = {
    title: event.title,
    description: event.description,
    start: new Date(event.start),
    end: event.end ? new Date(event.end) : null,
    allDay: event.allDay,
    location: event.location,
    modality: event.meetLink ? ("online" as const) : null,
    category,
    categorySource,
    googleCalendarId: calendarId,
    lastSyncedAt: new Date(),
    syncStatus: "OK",
    syncError: null,
  };

  if (existing) {
    return prisma.agendaEvent.update({
      where: { id: existing.id },
      data: sharedData,
      include: agendaEventInclude,
    });
  }

  const responsibleId = await matchResponsibleByEmail(event.organizerEmail);
  return prisma.agendaEvent.create({
    data: {
      ...sharedData,
      origin: "GOOGLE",
      status: "A_FAZER",
      priority: "normal",
      googleEventId: event.id,
      responsibleId,
    },
    include: agendaEventInclude,
  });
}
