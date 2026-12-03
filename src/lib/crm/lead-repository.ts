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
import { sendCapiEvent } from "@/lib/integracoes/meta-capi";
import type {
  TrackClickEvent,
  TrackRequest,
  TrackTouch,
  TrackVisit,
} from "./types";

/** Dispara em segundo plano, sem bloquear quem chamou — a Conversions API
 * NUNCA pode atrasar/derrubar a ingestão do lead ou a confirmação de um
 * agendamento. Seguro no modelo de deploy deste projeto (servidor Node
 * persistente via Docker, não uma function serverless que mata o processo
 * assim que a resposta HTTP sai). */
function fireCapiEvent(...args: Parameters<typeof sendCapiEvent>): void {
  sendCapiEvent(...args).catch(() => {
    // sendCapiEvent já loga a falha internamente; aqui só evita um
    // unhandled promise rejection.
  });
}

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
  attribution?: Record<string, unknown>,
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
        ...(attribution ? { attribution } : {}),
      }),
      occurredAt: new Date(e.timestamp),
    }));
}

/** Classifica o toque atual (se houver) para o mesmo vocabulário de canal do
 * first-touch — reaproveita `classifyLeadSource`, só muda o input (toque
 * mais recente em vez do primeiro). */
function classifyCurrentTouch(touch: TrackTouch | undefined) {
  if (!touch || (!touch.referrer && !touch.utm)) return null;
  return classifyLeadSource({
    firstReferrer: touch.referrer,
    utm: touch.utm,
    landingPage: touch.landingPage,
  });
}

/** Persiste um lead a partir de um snapshot de comportamento (+ dados declarados). */
/** Retira o consentimento de marketing de um contato que já existe. */
export async function withdrawMarketingConsent(
  tenantId: string,
  trackingCode: string,
): Promise<void> {
  await prisma.lead.updateMany({
    where: { tenantId, trackingCode },
    data: { marketingConsent: false },
  });
}

export async function ingestLead(input: {
  request: TrackRequest;
  isBot: boolean;
  botScore: number;
  /** Resolvido no servidor via `resolvePublicTenant` (domínio) — nunca do
   * corpo da requisição, que não tem (nem deve ter) um campo tenantId. */
  tenantId: string;
  /** IP/user-agent da requisição HTTP (não fazem parte do TrackRequest —
   * são observados pelo servidor, não reportados pelo cliente). Só usados
   * para melhorar o match dos eventos da Conversions API. */
  ip?: string;
  userAgent?: string;
}): Promise<IngestResult> {
  const { request, isBot, botScore, tenantId, ip, userAgent } = input;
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

  const existing = await prisma.lead.findFirst({
    where: { trackingCode, tenantId },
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
        tenantId,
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
        marketingConsent: Boolean(request.marketingConsent),
        fbc: request.fbc ?? null,
        fbp: request.fbp ?? null,
        status: "NOVO",
        firstSeenAt: new Date(snapshot.firstVisit || Date.now()),
        lastSeenAt,
      },
      select: { id: true },
    });
    leadId = created.id;

    // Conversions API — "Lead": só em lead novo (não em todo pageview), não
    // bot, com consentimento de marketing. Fire-and-forget: nunca atrasa a
    // resposta de /api/crm/track.
    if (!isBot && request.marketingConsent) {
      fireCapiEvent({
        eventName: "Lead",
        eventId: `lead-${leadId}`,
        eventSourceUrl: request.landingPage ?? undefined,
        user: {
          email,
          phone,
          name,
          ip,
          userAgent,
          fbc: request.fbc,
          fbp: request.fbp,
        },
      });
    }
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
        // Reflete o estado ATUAL do consentimento de marketing e os cookies
        // mais recentes — ao contrário de firstReferrer/utm, não é "primeiro
        // valor vence": se o visitante revogar depois, isto tem que virar
        // false de novo (nunca mandar evento pra Meta sem permissão vigente).
        marketingConsent: Boolean(request.marketingConsent),
        ...(request.fbc ? { fbc: request.fbc } : {}),
        ...(request.fbp ? { fbp: request.fbp } : {}),
      },
    });
    leadId = existing.id;
  }

  // Linha do tempo: eventos de valor (idempotentes via @@unique[leadId,type,occurredAt]).
  const since = request.newEventsSince;
  const currentChannel = classifyCurrentTouch(request.currentTouch);
  const attribution = currentChannel
    ? {
        channel: currentChannel,
        referrer: request.currentTouch?.referrer ?? null,
        utm: request.currentTouch?.utm ?? null,
        capturedAt: request.currentTouch?.capturedAt ?? null,
      }
    : undefined;

  const events: LeadEventInput[] = [
    ...buildClickEvents(
      leadId,
      interactions.whatsappEvents,
      "whatsapp",
      since,
      attribution,
    ),
    ...buildClickEvents(
      leadId,
      interactions.schedulingEvents,
      "appointment",
      since,
      attribution,
    ),
  ];

  if (source === "assistant") {
    events.push({
      leadId,
      type: "assistant",
      page: null,
      payload: JSON.stringify({
        ...declared,
        ...(attribution ? { attribution } : {}),
      }),
      occurredAt: lastSeenAt,
    });
  }

  // Last-touch real (Épico 30): só em evento QUALIFICADO (não em pageview
  // passivo) — nunca mexe em firstSource/firstReferrer/utm, que ficam
  // congelados desde a criação do Lead.
  const isQualifiedTouch = source !== "passive" || events.length > 0;
  if (isQualifiedTouch && currentChannel) {
    await prisma.lead.update({
      where: { id: leadId },
      data: {
        lastSource: currentChannel,
        lastSourceAt: new Date(request.currentTouch?.capturedAt || Date.now()),
      },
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
  /** Mesmo tenant do Booking sendo ligado — nunca liga um Lead de outro
   * tenant a este agendamento, mesmo que trackingCode/e-mail coincidam. */
  tenantId: string;
  ip?: string;
  userAgent?: string;
}): Promise<void> {
  const trackingCode = input.trackingCode?.trim() || null;
  const email = input.email?.trim().toLowerCase() || null;
  const tenantId = input.tenantId;

  const leadSelect = {
    id: true,
    name: true,
    email: true,
    phone: true,
    isBot: true,
    marketingConsent: true,
    fbc: true,
    fbp: true,
  } as const;

  const lead =
    (trackingCode
      ? await prisma.lead.findFirst({
          where: { trackingCode, tenantId },
          select: leadSelect,
        })
      : null) ??
    (email
      ? await prisma.lead.findFirst({
          where: { email, tenantId },
          orderBy: { lastSeenAt: "desc" },
          select: leadSelect,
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

  // Conversions API — "Schedule": lead virou agendamento confirmado. Mesmo
  // gate de sempre (não bot, consentimento de marketing vigente no lead).
  if (!lead.isBot && lead.marketingConsent) {
    fireCapiEvent({
      eventName: "Schedule",
      eventId: `lead-converted-${lead.id}`,
      user: {
        email: lead.email,
        phone: lead.phone,
        name: lead.name,
        ip: input.ip,
        userAgent: input.userAgent,
        fbc: lead.fbc,
        fbp: lead.fbp,
      },
    });
  }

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
