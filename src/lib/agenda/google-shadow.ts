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

/**
 * Google devolve `dateTime` (com timezone embutido, ex. "...-03:00") para
 * eventos com hora, ou `date` ("YYYY-MM-DD", SEM timezone) para eventos de
 * dia inteiro. `new Date("YYYY-MM-DD")` trata isso como MEIA-NOITE UTC (regra
 * do JS para o formato "date-only" do ISO 8601) — num fuso negativo como o do
 * Brasil (UTC-3), meia-noite UTC já é o dia ANTERIOR às 21h local. Resultado
 * real (achado em produção): todo evento de dia inteiro importado do Google
 * aparecia um dia antes do que estava marcado no Google Agenda.
 *
 * Ancorar ao meio-dia local em vez de meia-noite evita a fronteira de dia
 * nos dois sentidos, o mesmo padrão já usado para eventos de dia inteiro
 * criados pelo próprio sistema (`combineDateTime` em
 * `agenda-event-repository.ts`/`google-sync.ts`).
 */
export function parseGoogleDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T12:00:00-03:00`);
  }
  return new Date(value);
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

/** Cria ou atualiza a linha-sombra de um evento externo do Google. Fase
 * 1.2D (MT-3): `tenantId` obrigatório na criação — a conexão Google em si
 * ainda é global (ver `docs/legispro/MT3_AGENDA_SECURITY.md`), mas a linha
 * "sombra" local sempre precisa pertencer a um tenant, nunca `tenantId: null`. */
export async function upsertGoogleShadow(
  event: GoogleCalendarEvent,
  calendarId: string,
  existing: ExistingShadow | undefined,
  tenantId: string,
) {
  const { category, categorySource } = resolveShadowCategory(event, existing);

  const sharedData = {
    title: event.title,
    description: event.description,
    start: parseGoogleDate(event.start),
    end: event.end ? parseGoogleDate(event.end) : null,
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
      tenantId,
      origin: "GOOGLE",
      status: "A_FAZER",
      priority: "normal",
      googleEventId: event.id,
      responsibleId,
    },
    include: agendaEventInclude,
  });
}
