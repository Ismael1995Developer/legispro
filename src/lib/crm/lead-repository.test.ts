import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrackRequest } from "./types";

const prismaMock = vi.hoisted(() => ({
  lead: {
    findFirst: vi.fn(),
    create: vi.fn(async (_args: { data: Record<string, unknown> }) => ({
      id: 0,
    })),
    update: vi.fn(async (_args: { data: Record<string, unknown> }) => ({})),
  },
  leadEvent: { upsert: vi.fn(async () => ({})) },
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const sendCapiEventMock = vi.hoisted(() =>
  vi.fn(async (_args: { eventName: string; eventId: string }) => true),
);
vi.mock("@/lib/integracoes/meta-capi", () => ({
  sendCapiEvent: sendCapiEventMock,
}));

import { ingestLead, linkLeadConversion } from "./lead-repository";

function baseRequest(overrides: Partial<TrackRequest>): TrackRequest {
  return {
    trackingCode: "lead-touchpoints-test",
    consent: true,
    source: "form",
    snapshot: {
      firstVisit: Date.now(),
      lastVisit: Date.now(),
      visits: [],
      interactions: {
        calculatorUsed: false,
        assistantUsed: false,
        whatsappClicks: 0,
        schedulingClicks: 0,
        newsletter: false,
      },
      providedData: { consent: true },
    },
    ...overrides,
  };
}

/** Chamadas a `prisma.lead.update` que efetivamente tocam lastSource — no
 * caminho de lead já existente há também um update "principal" (temperatura/
 * score), sem relação com atribuição, que não deve ser confundido com ele. */
function lastSourceUpdateCalls() {
  return prismaMock.lead.update.mock.calls.filter(
    ([arg]) => "lastSource" in arg.data,
  );
}

describe("ingestLead — first touch / last touch reais (Épico 29/30/54)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.lead.create.mockResolvedValue({ id: 1 });
  });

  it("Evento 1 (Instagram, lead novo) → firstSource e lastSource ficam INSTAGRAM", async () => {
    prismaMock.lead.findFirst.mockResolvedValueOnce(null); // lead novo

    await ingestLead({
      request: baseRequest({
        firstReferrer: "https://www.instagram.com/karinepaulinoadvocacia/",
        currentTouch: {
          referrer: "https://www.instagram.com/karinepaulinoadvocacia/",
        },
      }),
      isBot: false,
      botScore: 0,
      tenantId: "t1",
    });

    const createData = prismaMock.lead.create.mock.calls[0][0].data;
    expect(createData.source).toBe("INSTAGRAM");

    const lastSourceCalls = lastSourceUpdateCalls();
    expect(lastSourceCalls).toHaveLength(1);
    expect(lastSourceCalls[0][0].data.lastSource).toBe("INSTAGRAM");
  });

  it("Evento 2 (Google, lead existente) → lastSource vira GOOGLE_ADS; update principal nunca toca em source/lastSource", async () => {
    prismaMock.lead.findFirst.mockResolvedValueOnce({
      id: 1,
      consentAt: null,
    });

    await ingestLead({
      request: baseRequest({
        currentTouch: { utm: { utm_source: "google", utm_medium: "cpc" } },
      }),
      isBot: false,
      botScore: 0,
      tenantId: "t1",
    });

    expect(prismaMock.lead.update).toHaveBeenCalledTimes(2); // principal + lastSource
    const mainUpdateData = prismaMock.lead.update.mock.calls[0][0].data;
    expect(mainUpdateData).not.toHaveProperty("source");
    expect(mainUpdateData).not.toHaveProperty("lastSource");

    const lastSourceCalls = lastSourceUpdateCalls();
    expect(lastSourceCalls).toHaveLength(1);
    expect(lastSourceCalls[0][0].data.lastSource).toBe("GOOGLE_ADS");
  });

  it("Evento 3 (WhatsApp, lead existente) → lastSource vira WHATSAPP", async () => {
    prismaMock.lead.findFirst.mockResolvedValueOnce({
      id: 1,
      consentAt: null,
    });

    await ingestLead({
      request: baseRequest({
        currentTouch: { referrer: "https://api.whatsapp.com/send?phone=1" },
      }),
      isBot: false,
      botScore: 0,
      tenantId: "t1",
    });

    const lastSourceCalls = lastSourceUpdateCalls();
    expect(lastSourceCalls).toHaveLength(1);
    expect(lastSourceCalls[0][0].data.lastSource).toBe("WHATSAPP");
  });

  it("pageview passivo sem toque novo NÃO atualiza lastSource (Épico 33 — não é 'todo pageview')", async () => {
    prismaMock.lead.findFirst.mockResolvedValueOnce({
      id: 1,
      consentAt: null,
    });

    await ingestLead({
      request: baseRequest({ source: "passive", currentTouch: undefined }),
      isBot: false,
      botScore: 0,
      tenantId: "t1",
    });

    expect(prismaMock.lead.update).toHaveBeenCalledTimes(1); // só o principal
    expect(lastSourceUpdateCalls()).toHaveLength(0);
  });

  it("pageview passivo MESMO com UTM não atualiza lastSource (só evento qualificado conta)", async () => {
    prismaMock.lead.findFirst.mockResolvedValueOnce({
      id: 1,
      consentAt: null,
    });

    await ingestLead({
      request: baseRequest({
        source: "passive",
        currentTouch: { utm: { utm_source: "google", utm_medium: "cpc" } },
      }),
      isBot: false,
      botScore: 0,
      tenantId: "t1",
    });

    expect(lastSourceUpdateCalls()).toHaveLength(0);
  });
});

describe("ingestLead — Conversions API (evento 'Lead')", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.lead.create.mockResolvedValue({ id: 7 });
  });

  it("lead novo + consentimento de marketing + não-bot → dispara evento Lead", async () => {
    prismaMock.lead.findFirst.mockResolvedValueOnce(null);

    await ingestLead({
      request: baseRequest({ marketingConsent: true }),
      isBot: false,
      botScore: 0,
      tenantId: "t1",
    });

    expect(sendCapiEventMock).toHaveBeenCalledTimes(1);
    expect(sendCapiEventMock.mock.calls[0][0]).toMatchObject({
      eventName: "Lead",
      eventId: "lead-7",
    });
  });

  it("sem consentimento de marketing → NÃO dispara (mesmo lead novo, não-bot)", async () => {
    prismaMock.lead.findFirst.mockResolvedValueOnce(null);

    await ingestLead({
      request: baseRequest({ marketingConsent: false }),
      isBot: false,
      botScore: 0,
      tenantId: "t1",
    });

    expect(sendCapiEventMock).not.toHaveBeenCalled();
  });

  it("lead marcado como bot → NÃO dispara, mesmo com consentimento", async () => {
    prismaMock.lead.findFirst.mockResolvedValueOnce(null);

    await ingestLead({
      request: baseRequest({ marketingConsent: true }),
      isBot: true,
      botScore: 90,
      tenantId: "t1",
    });

    expect(sendCapiEventMock).not.toHaveBeenCalled();
  });

  it("update de lead já existente NUNCA dispara o evento Lead de novo (só na criação)", async () => {
    prismaMock.lead.findFirst.mockResolvedValueOnce({
      id: 7,
      consentAt: null,
    });

    await ingestLead({
      request: baseRequest({ marketingConsent: true }),
      isBot: false,
      botScore: 0,
      tenantId: "t1",
    });

    expect(sendCapiEventMock).not.toHaveBeenCalled();
  });
});

describe("linkLeadConversion — Conversions API (evento 'Schedule')", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lead com consentimento de marketing + não-bot → dispara evento Schedule", async () => {
    prismaMock.lead.findFirst.mockResolvedValueOnce({
      id: 3,
      name: "Ana Souza",
      email: "ana@example.com",
      phone: "51999990000",
      isBot: false,
      marketingConsent: true,
      fbc: null,
      fbp: null,
    });

    await linkLeadConversion({
      trackingCode: "abc",
      email: "ana@example.com",
      bookingId: 55,
      tenantId: "t1",
    });

    expect(sendCapiEventMock).toHaveBeenCalledTimes(1);
    expect(sendCapiEventMock.mock.calls[0][0]).toMatchObject({
      eventName: "Schedule",
      eventId: "lead-converted-3",
    });
  });

  it("lead bot ou sem consentimento de marketing → NÃO dispara Schedule", async () => {
    prismaMock.lead.findFirst.mockResolvedValueOnce({
      id: 4,
      name: "Bot Suspeito",
      email: "bot@example.com",
      phone: null,
      isBot: true,
      marketingConsent: true,
      fbc: null,
      fbp: null,
    });

    await linkLeadConversion({
      trackingCode: "xyz",
      email: "bot@example.com",
      bookingId: 56,
      tenantId: "t1",
    });

    expect(sendCapiEventMock).not.toHaveBeenCalled();
  });
});
