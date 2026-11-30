import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getCommunications,
  resetCommunicationsCache,
  type Communications,
} from "./leadforge";
import { applyReceipts, recordReceipts, type ReceiptKind } from "./service";

const ENV = {
  LEADFORGE_BRIDGE_URL: "https://leadforgedigital.com.br/",
  LEGISPRO_PLATFORM_SECRET: "x".repeat(40),
};

const ann = (
  id: string,
  format: "STRIP" | "CORNER" | "MODAL",
): Communications["announcements"][number] => ({
  id,
  format,
  title: `Título ${id}`,
  body: "Texto",
  linkLabel: null,
  linkUrl: null,
  frameHtml: null,
  imageUrl: null,
});

const PAYLOAD: Communications = {
  announcements: [ann("f1", "STRIP"), ann("f2", "STRIP"), ann("c1", "CORNER")],
  news: [
    {
      id: "n1",
      title: "Novidade",
      body: "Mudou",
      linkLabel: "Ver",
      linkUrl: "https://leadforgedigital.com.br/x",
      publishedAt: "2026-11-16T12:00:00.000Z",
    },
  ],
  maintenance: [],
};

function okFetch(body: unknown, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

beforeEach(() => resetCommunicationsCache());

describe("getCommunications (ponte LeadForge, Bug-033)", () => {
  it("chama a rota de máquina com o segredo e o slug do escritório", async () => {
    const fetchImpl = okFetch(PAYLOAD);
    const out = await getCommunications("org-abc12345", {
      env: ENV,
      fetchImpl,
    });
    expect(out).toEqual(PAYLOAD);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(
      "https://leadforgedigital.com.br/api/platform/legispro/comunicacao?tenantSlug=org-abc12345",
    );
    expect((init.headers as Record<string, string>)["x-platform-secret"]).toBe(
      ENV.LEGISPRO_PLATFORM_SECRET,
    );
  });

  it("sem ponte configurada não chama nada e devolve vazio", async () => {
    const fetchImpl = okFetch(PAYLOAD);
    const out = await getCommunications("org-abc12345", { env: {}, fetchImpl });
    expect(out).toEqual({ announcements: [], news: [], maintenance: [] });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("guarda por escritório por 5 minutos", async () => {
    const fetchImpl = okFetch(PAYLOAD);
    await getCommunications("org-abc12345", { env: ENV, fetchImpl, now: 0 });
    await getCommunications("org-abc12345", {
      env: ENV,
      fetchImpl,
      now: 4 * 60_000,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    await getCommunications("org-outro123", { env: ENV, fetchImpl, now: 0 });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("recusa link que não é https e resposta fora do formato", async () => {
    const ruim = {
      ...PAYLOAD,
      news: [{ ...PAYLOAD.news[0], linkUrl: "javascript:alert(1)" }],
    };
    expect(
      await getCommunications("org-abc12345", {
        env: ENV,
        fetchImpl: okFetch(ruim),
      }),
    ).toEqual({ announcements: [], news: [], maintenance: [] });
  });

  it("Feature-039: mantém o documento HTML com CSP e descarta o que vem sem ela", async () => {
    const comCsp = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src none"></head><body>ok</body></html>`;
    const payload = {
      ...PAYLOAD,
      announcements: [
        { ...ann("h1", "STRIP"), frameHtml: comCsp },
        { ...ann("h2", "CORNER"), frameHtml: "<script>alert(1)</script>" },
      ],
    };
    const out = await getCommunications("org-abc12345", {
      env: ENV,
      fetchImpl: okFetch(payload),
      now: 0,
    });
    expect(out.announcements[0].frameHtml).toBe(comCsp);
    expect(out.announcements[1].frameHtml).toBeNull();
  });

  it("Feature-038.4: a imagem vira URL absoluta da ponte; caminho estranho é descartado", async () => {
    const payload = {
      ...PAYLOAD,
      announcements: [
        {
          ...ann("i1", "STRIP"),
          imageUrl: "/api/public/saas/anuncio-imagem/cmabcdefghij1234",
        },
        { ...ann("i2", "CORNER"), imageUrl: "https://evil.test/x.png" },
        { ...ann("i3", "MODAL"), imageUrl: "/api/outra/rota/cmabcdefghij1234" },
      ],
    };
    const out = await getCommunications("org-abc12345", {
      env: ENV,
      fetchImpl: okFetch(payload),
      now: 0,
    });
    expect(out.announcements[0].imageUrl).toBe(
      "https://leadforgedigital.com.br/api/public/saas/anuncio-imagem/cmabcdefghij1234",
    );
    expect(out.announcements[1].imageUrl).toBeNull();
    expect(out.announcements[2].imageUrl).toBeNull();
  });

  it("falha passageira mantém o que já se mostrava", async () => {
    await getCommunications("org-abc12345", {
      env: ENV,
      fetchImpl: okFetch(PAYLOAD),
      now: 0,
    });
    const out = await getCommunications("org-abc12345", {
      env: ENV,
      fetchImpl: okFetch({ error: "x" }, 503),
      now: 6 * 60_000,
    });
    expect(out).toEqual(PAYLOAD);
  });
});

describe("applyReceipts", () => {
  it("um por formato: o primeiro que o usuário ainda não fechou", () => {
    const none = applyReceipts(PAYLOAD, new Map());
    expect(none.announcements.map((a) => a.id)).toEqual(["f1", "c1"]);
    expect(none.unread).toBe(1);

    const receipts = new Map<string, ReceiptKind>([
      ["f1", "dismissed"],
      ["n1", "read"],
    ]);
    const after = applyReceipts(PAYLOAD, receipts);
    expect(after.announcements.map((a) => a.id)).toEqual(["f2", "c1"]);
    expect(after.news[0].read).toBe(true);
    expect(after.unread).toBe(0);
  });
});

describe("recordReceipts", () => {
  it("grava só ids publicados para o escritório, sem repetir", async () => {
    const createMany = vi.fn(async ({ data }: { data: unknown[] }) => ({
      count: data.length,
    }));
    const db = { announcementReceipt: { createMany } } as never;
    const saved = await recordReceipts(db, {
      tenantId: "t1",
      userId: 7,
      ids: ["f1", "f1", "de-outro-escritorio"],
      allowed: new Set(["f1", "f2"]),
      kind: "dismissed",
    });
    expect(saved).toBe(1);
    expect(createMany).toHaveBeenCalledWith({
      data: [
        {
          tenantId: "t1",
          userId: 7,
          announcementId: "f1",
          kind: "dismissed",
        },
      ],
      skipDuplicates: true,
    });
  });

  it("nada permitido, nada gravado", async () => {
    const createMany = vi.fn();
    const db = { announcementReceipt: { createMany } } as never;
    expect(
      await recordReceipts(db, {
        tenantId: "t1",
        userId: 7,
        ids: ["x"],
        allowed: new Set(),
        kind: "read",
      }),
    ).toBe(0);
    expect(createMany).not.toHaveBeenCalled();
  });
});
