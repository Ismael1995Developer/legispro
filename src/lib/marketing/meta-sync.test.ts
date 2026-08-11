import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => {
  const store = {
    account: null as Record<string, unknown> | null,
    campaign: null as Record<string, unknown> | null,
    insight: null as Record<string, unknown> | null,
  };
  return {
    store,
    marketingSyncLog: {
      create: vi.fn(async () => ({ id: 1 })),
      update: vi.fn(async () => ({})),
    },
    marketingAdAccount: {
      findUnique: vi.fn(async () => store.account),
      upsert: vi.fn(async ({ create }: { create: Record<string, unknown> }) => {
        store.account = { id: 1, ...create };
        return store.account;
      }),
      update: vi.fn(async () => ({})),
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
    marketingCampaign: {
      findUnique: vi.fn(async () => store.campaign),
      upsert: vi.fn(async ({ create }: { create: Record<string, unknown> }) => {
        store.campaign = { id: 10, ...create };
        return store.campaign;
      }),
    },
    marketingAdSet: {
      findUnique: vi.fn(async () => null),
      upsert: vi.fn(async () => ({ id: 1 })),
    },
    marketingAd: {
      findUnique: vi.fn(async () => null),
      upsert: vi.fn(async () => ({ id: 1 })),
    },
    marketingCampaignInsight: {
      findUnique: vi.fn(async () => store.insight),
      upsert: vi.fn(async ({ create }: { create: Record<string, unknown> }) => {
        store.insight = { id: 1, ...create };
        return store.insight;
      }),
    },
    auditLog: { create: vi.fn(async () => ({})) },
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: db }));

import { runMetaAdsSync } from "./meta-sync";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const ACCOUNT_BODY = {
  id: "act_123",
  name: "Karine Paulino Advocacia",
  currency: "BRL",
  timezone_name: "America/Sao_Paulo",
  account_status: 1,
};
const CAMPAIGNS_BODY = {
  data: [
    {
      id: "c1",
      name: "Trabalhista Caxias — Agosto",
      status: "ACTIVE",
      effective_status: "ACTIVE",
    },
  ],
};
const EMPTY_LIST = { data: [] };
const INSIGHTS_BODY = {
  data: [
    {
      campaign_id: "c1",
      spend: "100",
      impressions: "1000",
      reach: "800",
      clicks: "50",
      actions: [{ action_type: "lead", value: "5" }],
      date_start: "2026-08-01",
      date_stop: "2026-08-01",
    },
  ],
};

describe("runMetaAdsSync — idempotência (Épico 19/51)", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    db.store.account = null;
    db.store.campaign = null;
    db.store.insight = null;
    vi.clearAllMocks();
    process.env.META_ACCESS_TOKEN = "test-token";
    process.env.META_AD_ACCOUNT_ID = "123";

    fetchMock = vi.fn(async (url: string) => {
      const path = url.toString();
      if (path.includes("/insights")) return jsonResponse(INSIGHTS_BODY);
      if (path.includes("/campaigns")) return jsonResponse(CAMPAIGNS_BODY);
      if (path.includes("/adsets")) return jsonResponse(EMPTY_LIST);
      if (path.includes("/ads")) return jsonResponse(EMPTY_LIST);
      return jsonResponse(ACCOUNT_BODY);
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.META_ACCESS_TOKEN;
    delete process.env.META_AD_ACCOUNT_ID;
  });

  it("primeira sync cria; segunda sync com os MESMOS dados atualiza — nunca duplica", async () => {
    const first = await runMetaAdsSync(null);
    expect(first.status).toBe("SUCCESS");
    expect(first.recordsCreated).toBeGreaterThan(0);
    expect(first.recordsUpdated).toBe(0);

    // 2ª rodada: findUnique de campanha agora "encontra" a que a 1ª criou —
    // simula o estado real do banco após a 1ª sync.
    const second = await runMetaAdsSync(null);
    expect(second.status).toBe("SUCCESS");
    expect(second.recordsCreated).toBe(0);
    expect(second.recordsUpdated).toBeGreaterThan(0);

    // upsert (nunca create puro) em todos os pontos — a garantia estrutural
    // contra duplicata é a constraint única, exercida via upsert sempre.
    expect(db.marketingCampaign.upsert).toHaveBeenCalledTimes(2);
  });

  it("sem configuração (token/conta ausentes), falha graciosamente e registra o log — não lança exceção", async () => {
    delete process.env.META_ACCESS_TOKEN;
    const result = await runMetaAdsSync(null);
    expect(result.status).toBe("FAILED");
    expect(result.errorMessage).toContain("não configurada");
    expect(db.marketingSyncLog.update).toHaveBeenCalled();
  });

  it("falha no meio do sync não apaga o que já foi upsertado (Épico 17) — reporta erro sem lançar", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      const path = url.toString();
      if (path.includes("/insights")) {
        return jsonResponse({ error: { message: "Down", code: 1 } }, 500);
      }
      if (path.includes("/campaigns")) return jsonResponse(CAMPAIGNS_BODY);
      if (path.includes("/adsets")) return jsonResponse(EMPTY_LIST);
      if (path.includes("/ads")) return jsonResponse(EMPTY_LIST);
      return jsonResponse(ACCOUNT_BODY);
    });

    const result = await runMetaAdsSync(null);
    expect(result.status).toBe("FAILED");
    // Conta e campanha já foram upsertadas antes do insights falhar.
    expect(db.marketingAdAccount.upsert).toHaveBeenCalledTimes(1);
    expect(db.marketingCampaign.upsert).toHaveBeenCalledTimes(1);
    expect(db.marketingCampaignInsight.upsert).not.toHaveBeenCalled();
  }, 15_000);
});
