/**
 * Repositório do CRM — persistência de leads no PostgreSQL (Prisma).
 *
 * Responsável por: recalcular score no servidor, inferir área, agregar métricas
 * de comportamento e fazer upsert do Lead por `trackingCode`, além de gravar a
 * linha do tempo (LeadEvent) de forma idempotente.
 */

import { prisma } from "@/lib/prisma";
import { computeScore } from "./scoring";
import { inferAreaFromVisits } from "./area-inference";
import { classifyLeadSource } from "./source-classification";
import type { TrackClickEvent, TrackRequest, TrackVisit } from "./types";

export interface IngestResult {
  leadId: number;
  temperature: string;
  score: number;
}

interface LeadEventInput {
  leadId: number;
  type: string;
  page: string | null;
  payload: string | null;
  occurredAt: Date;
}

function computeTopPages(
  visits: TrackVisit[],
): Array<{ page: string; count: number }> {
  const counts: Record<string, number> = {};
  for (const v of visits) counts[v.page] = (counts[v.page] || 0) + 1;
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([page, count]) => ({ page, count }));
}

function buildClickEvents(
  leadId: number,
  list: TrackClickEvent[] | undefined,
  type: string,
  since?: number,
): LeadEventInput[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter(
      (e) =>
        e &&
        typeof e.timestamp === "number" &&
        (since === undefined || e.timestamp > since),
    )
    .map((e) => ({
      leadId,
      type,
      page: e.origin ?? null,
      payload: JSON.stringify({
        origin: e.origin,
        label: e.label ?? null,
        elementType: e.elementType ?? null,
      }),
      occurredAt: new Date(e.timestamp),
    }));
}

/** Persiste um lead a partir de um snapshot de comportamento (+ dados declarados). */
export async function ingestLead(input: {
  request: TrackRequest;
  isBot: boolean;
  botScore: number;
}): Promise<IngestResult> {
  const { request, isBot, botScore } = input;
  const { trackingCode, snapshot, declared, source } = request;
  const { visits, interactions, providedData } = snapshot;

  const scoring = computeScore(visits, interactions, providedData);
  const inferredArea = inferAreaFromVisits(visits);
  const declaredArea = declared?.area?.trim() || null;

  const totalTimeSec = visits.reduce((s, v) => s + (v.timeOnPage || 0), 0);
  const topPages = JSON.stringify(computeTopPages(visits));
  const interactionsAgg = JSON.stringify({
    calculatorUsed: interactions.calculatorUsed,
    assistantUsed: interactions.assistantUsed,
    whatsappClicks: interactions.whatsappClicks,
    schedulingClicks: interactions.schedulingClicks,
    newsletter: interactions.newsletter,
  });

  const consent = Boolean(request.consent ?? providedData.consent);
  const name = providedData.name?.trim() || null;
  const email = providedData.email?.trim().toLowerCase() || null;
  const phone = providedData.phone?.trim() || null;
  const intent = declared?.intent ?? null;
  const situation = declared?.situation?.trim() || null;
  const context = declared?.context?.trim() || null;

  const now = new Date();
  const lastSeenAt = new Date(snapshot.lastVisit || Date.now());

  const existing = await prisma.lead.findUnique({
    where: { trackingCode },
    select: { id: true, consentAt: true },
  });

  let leadId: number;

  if (!existing) {
    // Classificado só aqui, na criação — nunca recalculado num update
    // (mesma imutabilidade de firstReferrer/utm/landingPage, Épico 21).
    const source = classifyLeadSource({
      firstReferrer: request.firstReferrer,
      utm: request.utm,
      landingPage: request.landingPage,
    });
    const created = await prisma.lead.create({
      data: {
        trackingCode,
        name,
        email,
        phone,
        temperature: scoring.temperature,
        score: scoring.score,
        probability: scoring.probability,
        scoreBreakdown: JSON.stringify(scoring.breakdown),
        inferredArea,
        declaredArea,
        intent,
        situation,
        context,
        firstReferrer: request.firstReferrer ?? null,
        landingPage: request.landingPage ?? null,
        utm: request.utm ? JSON.stringify(request.utm) : null,
        source,
        totalVisits: visits.length,
        totalTimeSec,
        topPages,
        interactions: interactionsAgg,
        isBot,
        botScore,
        consent,
        consentAt: consent ? now : null,
        status: "NOVO",
        firstSeenAt: new Date(snapshot.firstVisit || Date.now()),
        lastSeenAt,
      },
      select: { id: true },
    });
    leadId = created.id;
  } else {
    // Em updates, nunca apagamos PII/área já capturada: só sobrescrevemos quando há valor novo.
    await prisma.lead.update({
      where: { id: existing.id },
      data: {
        temperature: scoring.temperature,
        score: scoring.score,
        probability: scoring.probability,
        scoreBreakdown: JSON.stringify(scoring.breakdown),
        totalVisits: visits.length,
        totalTimeSec,
        topPages,
        interactions: interactionsAgg,
        isBot,
        botScore,
        lastSeenAt,
        ...(name ? { name } : {}),
        ...(email ? { email } : {}),
        ...(phone ? { phone } : {}),
        ...(inferredArea ? { inferredArea } : {}),
        ...(declaredArea ? { declaredArea } : {}),
        ...(intent ? { intent } : {}),
        ...(situation ? { situation } : {}),
        ...(context ? { context } : {}),
        ...(consent
          ? { consent: true, consentAt: existing.consentAt ?? now }
          : {}),
      },
    });
    leadId = existing.id;
  }

  // Linha do tempo: eventos de valor (idempotentes via @@unique[leadId,type,occurredAt]).
  const since = request.newEventsSince;
  const events: LeadEventInput[] = [
    ...buildClickEvents(leadId, interactions.whatsappEvents, "whatsapp", since),
    ...buildClickEvents(
      leadId,
      interactions.schedulingEvents,
      "appointment",
      since,
    ),
  ];

  if (source === "assistant") {
    events.push({
      leadId,
      type: "assistant",
      page: null,
      payload: JSON.stringify(declared ?? {}),
      occurredAt: lastSeenAt,
    });
  }

  for (const ev of events) {
    await prisma.leadEvent.upsert({
      where: {
        leadId_type_occurredAt: {
          leadId: ev.leadId,
          type: ev.type,
          occurredAt: ev.occurredAt,
        },
      },
      create: ev,
      update: {},
    });
  }

  return {
    leadId,
    temperature: scoring.temperature,
    score: scoring.score,
  };
}

/**
 * Liga um lead a um agendamento criado (conversão = semente de ML).
 * Procura por trackingCode e, em fallback, pelo e-mail. Marca status GANHO e
 * registra um evento "conversion" na linha do tempo.
 */
export async function linkLeadConversion(input: {
  trackingCode?: string | null;
  email?: string | null;
  bookingId: number;
}): Promise<void> {
  const trackingCode = input.trackingCode?.trim() || null;
  const email = input.email?.trim().toLowerCase() || null;

  const lead =
    (trackingCode
      ? await prisma.lead.findUnique({
          where: { trackingCode },
          select: { id: true },
        })
      : null) ??
    (email
      ? await prisma.lead.findFirst({
          where: { email },
          orderBy: { lastSeenAt: "desc" },
          select: { id: true },
        })
      : null);

  if (!lead) return;

  await prisma.lead.update({
    where: { id: lead.id },
    data: {
      convertedBookingId: input.bookingId,
      status: "GANHO",
    },
  });

  await prisma.leadEvent.upsert({
    where: {
      leadId_type_occurredAt: {
        leadId: lead.id,
        type: "conversion",
        occurredAt: new Date(0),
      },
    },
    create: {
      leadId: lead.id,
      type: "conversion",
      page: null,
      payload: JSON.stringify({ bookingId: input.bookingId }),
      occurredAt: new Date(0),
    },
    update: {
      payload: JSON.stringify({ bookingId: input.bookingId }),
    },
  });
}
