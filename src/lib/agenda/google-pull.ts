/**
 * Leitura Google Agenda → sistema ("sombras" AgendaEvent origin=GOOGLE).
 *
 * Antes vivia dentro de `getAgenda` e só rodava quando alguém abria a tela
 * Agenda — o Dashboard contava sobre dados que podiam estar parados havia
 * dias. Agora é um módulo próprio: a Agenda puxa a cada abertura e o
 * Dashboard puxa no máximo a cada 5 min (`refreshGoogleShadowsIfStale`),
 * sem nunca esperar mais que alguns segundos pelo Google.
 *
 * Legispro (Feature-025.8): tudo por escritório — cada consulta filtra por
 * `tenantId` (prazo/audiência pelo processo do tenant) e o estado "última
 * leitura / leitura em andamento" é um mapa por tenant.
 */

import { prisma } from "@/lib/prisma";
import {
  getGoogleStatus,
  readUpcomingGoogleEvents,
  type GoogleCalendarEvent,
} from "@/lib/integracoes/google";
import { startOfToday } from "@/lib/dashboard/date";
import {
  markShadowsRemovedInGoogle,
  shadowNeedsUpdate,
  upsertGoogleShadow,
} from "./google-shadow";
import { agendaEventInclude } from "./repository-shared";

type ShadowRow = Awaited<ReturnType<typeof upsertGoogleShadow>>;

export interface GooglePullResult {
  /** Sombras ativas sincronizadas neste ciclo. */
  shadowedRows: ShadowRow[];
  /** Sombras ativas que o Google não devolveu agora (falha passageira):
   * exibidas com os dados já salvos. */
  untouchedShadows: ShadowRow[];
  /** Eventos que o Google devolveu mas não deu para gravar: exibidos crus. */
  fallbackGoogleEvents: GoogleCalendarEvent[];
}

const SHADOW_BATCH = 10;

/**
 * Evento "do Google" de verdade: não é do sistema (o id está num prazo,
 * audiência, agendamento ou evento interno) NEM foi publicado por ele (marca
 * em `extendedProperties`). A marca cobre o que o id não cobre: se o Google
 * estava fora do ar quando o item foi excluído aqui, a linha local some, o
 * evento fica no Google, e sem a marca voltava como "evento externo"
 * (Feature-031.5).
 */
export function isExternalGoogleEvent(
  event: { id: string; createdByLegispro?: boolean },
  ownedGoogleIds: ReadonlySet<string>,
): boolean {
  return !ownedGoogleIds.has(event.id) && !event.createdByLegispro;
}

export async function pullGoogleShadows(
  tenantId: string,
  now: Date = new Date(),
): Promise<GooglePullResult> {
  const today = startOfToday(now);
  const [existingShadows, googleRead] = await Promise.all([
    // Sombras já existentes — fallback de exibição se o Google não devolver
    // o evento neste ciclo (desconectado, falha pontual etc.); sem isso um
    // problema passageiro no Google faria eventos já importados sumirem.
    prisma.agendaEvent.findMany({
      where: {
        tenantId,
        origin: "GOOGLE",
        status: { notIn: ["CONCLUIDO", "CANCELADO"] },
        start: { gte: today },
      },
      orderBy: { start: "asc" },
      take: 100,
      include: agendaEventInclude,
    }),
    readUpcomingGoogleEvents(tenantId),
  ]);
  lastPullAt.set(tenantId, Date.now());
  const googleEvents = googleRead.events;
  const googleIds = googleEvents.map((e) => e.id);

  // Tudo que O SISTEMA já publicou no Google (prazo/audiência/agendamento/
  // evento avulso) não é "evento externo". Antes isso era deduzido de listas
  // com filtro de status/data e `take: 100` — um prazo concluído pelo
  // Kanban, uma audiência cancelada ou um evento avulso concluído
  // continuavam no Google, não estavam nas listas, e voltavam como evento
  // "do Google" duplicado. Agora pergunta ao banco por id.
  const [
    ownedDeadlines,
    ownedHearings,
    ownedBookings,
    ownedEvents,
    knownShadows,
  ] =
    googleIds.length === 0
      ? [[], [], [], [], []]
      : await Promise.all([
          prisma.deadline.findMany({
            where: { googleEventId: { in: googleIds }, process: { tenantId } },
            select: { googleEventId: true },
          }),
          prisma.hearing.findMany({
            where: { googleEventId: { in: googleIds }, process: { tenantId } },
            select: { googleEventId: true },
          }),
          prisma.booking.findMany({
            where: { googleEventId: { in: googleIds }, tenantId },
            select: { googleEventId: true },
          }),
          prisma.agendaEvent.findMany({
            where: {
              tenantId,
              origin: "INTERNO",
              googleEventId: { in: googleIds },
            },
            select: { googleEventId: true },
          }),
          // Sombras de QUALQUER status (inclusive concluídas): sem isso um
          // evento do Google marcado como concluído aqui não era achado, o
          // sync tentava criar outra sombra e o evento reaparecia.
          prisma.agendaEvent.findMany({
            where: {
              tenantId,
              origin: "GOOGLE",
              googleEventId: { in: googleIds },
            },
            include: agendaEventInclude,
          }),
        ]);
  const ownedGoogleIds = new Set(
    [...ownedDeadlines, ...ownedHearings, ...ownedBookings, ...ownedEvents]
      .map((r) => r.googleEventId)
      .filter((id): id is string => Boolean(id)),
  );
  const externalGoogleEvents = googleEvents.filter((e) =>
    isExternalGoogleEvent(e, ownedGoogleIds),
  );

  const shadowByGoogleId = new Map(
    knownShadows
      .filter((s) => s.googleEventId)
      .map((s) => [s.googleEventId as string, s]),
  );
  const { calendarId } = await getGoogleStatus(tenantId);

  // Grava só o que mudou, em lotes pequenos (antes: um UPDATE por evento,
  // todos em paralelo, a cada abertura da Agenda). allSettled: uma falha
  // pontual não derruba a agenda — o evento cai no fallback "google_event".
  const shadowOutcomes: PromiseSettledResult<ShadowRow>[] = [];
  for (let i = 0; i < externalGoogleEvents.length; i += SHADOW_BATCH) {
    const batch = externalGoogleEvents.slice(i, i + SHADOW_BATCH);
    shadowOutcomes.push(
      ...(await Promise.allSettled(
        batch.map((event) => {
          const existing = shadowByGoogleId.get(event.id);
          if (existing && !shadowNeedsUpdate(event, calendarId, existing)) {
            return Promise.resolve(existing as ShadowRow);
          }
          return upsertGoogleShadow(event, calendarId, existing, tenantId);
        }),
      )),
    );
  }
  const syncedShadows = shadowOutcomes
    .filter(
      (r): r is PromiseFulfilledResult<ShadowRow> => r.status === "fulfilled",
    )
    .map((r) => r.value);
  const touchedGoogleIds = new Set(syncedShadows.map((r) => r.googleEventId));
  // Concluída/cancelada aqui continua sincronizada, mas sai da Agenda.
  const shadowedRows = syncedShadows.filter(
    (r) => r.status !== "CONCLUIDO" && r.status !== "CANCELADO",
  );
  const failedEventIds = new Set(
    externalGoogleEvents
      .filter((_, i) => shadowOutcomes[i].status === "rejected")
      .map((e) => e.id),
  );
  const fallbackGoogleEvents = externalGoogleEvents.filter((e) =>
    failedEventIds.has(e.id),
  );

  // Leitura COMPLETA do Google: sombra futura cujo evento não veio foi
  // apagada lá — sai da Agenda. Só considera as que começam depois de
  // agora: o Google filtra por FIM ≥ agora, então um evento de hoje que já
  // terminou também "não vem" e não pode ser confundido com apagado.
  const returnedGoogleIds = new Set(googleIds);
  const removedShadowIds = googleRead.complete
    ? existingShadows
        .filter(
          (s) =>
            s.start > now &&
            s.googleEventId != null &&
            !returnedGoogleIds.has(s.googleEventId),
        )
        .map((s) => s.id)
    : [];
  if (removedShadowIds.length > 0) {
    await markShadowsRemovedInGoogle(removedShadowIds, tenantId).catch((err) =>
      console.error("Falha ao retirar sombras apagadas no Google:", err),
    );
  }
  // Sombras criadas pelo bug antigo para eventos que o PRÓPRIO sistema
  // publicou (ex.: "[Prazo] …" de um prazo concluído pelo Kanban): eram
  // duplicatas — saem da Agenda de vez.
  const duplicateShadowIds = existingShadows
    .filter((s) => s.googleEventId && ownedGoogleIds.has(s.googleEventId))
    .map((s) => s.id);
  if (duplicateShadowIds.length > 0) {
    await markShadowsRemovedInGoogle(
      duplicateShadowIds,
      tenantId,
      "duplicado",
    ).catch((err) =>
      console.error("Falha ao retirar sombras duplicadas:", err),
    );
  }
  const removedShadowSet = new Set([
    ...removedShadowIds,
    ...duplicateShadowIds,
  ]);

  const untouchedShadows = existingShadows.filter(
    (s) =>
      !removedShadowSet.has(s.id) &&
      (!s.googleEventId || !touchedGoogleIds.has(s.googleEventId)),
  );

  return { shadowedRows, untouchedShadows, fallbackGoogleEvents };
}

/* ------------------------- Atualização sob demanda ------------------------ */

const lastPullAt = new Map<string, number>();
const inflight = new Map<string, Promise<unknown>>();

/** Só para testes. */
export function resetGooglePullState(): void {
  lastPullAt.clear();
  inflight.clear();
}

/**
 * Puxa o Google se a última leitura (Agenda ou Dashboard) tiver mais de
 * `maxAgeMs`. Nunca segura quem chamou por mais de `timeoutMs`: se o Google
 * demorar, a leitura segue em segundo plano e quem chamou usa o que já está
 * no banco. Nunca lança. Retorna true se a leitura terminou a tempo.
 */
export async function refreshGoogleShadowsIfStale(
  tenantId: string,
  {
    maxAgeMs = 5 * 60_000,
    timeoutMs = 4_000,
  }: { maxAgeMs?: number; timeoutMs?: number } = {},
): Promise<boolean> {
  let running = inflight.get(tenantId);
  if (!running && Date.now() - (lastPullAt.get(tenantId) ?? 0) < maxAgeMs) {
    return true;
  }
  if (!running) {
    running = pullGoogleShadows(tenantId)
      .catch((err) => {
        console.error("Falha ao ler o Google Agenda:", err);
      })
      .finally(() => {
        inflight.delete(tenantId);
      });
    inflight.set(tenantId, running);
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), timeoutMs);
  });
  const done = running.then(() => true as const);
  try {
    return await Promise.race([done, timedOut]);
  } finally {
    clearTimeout(timer);
  }
}
