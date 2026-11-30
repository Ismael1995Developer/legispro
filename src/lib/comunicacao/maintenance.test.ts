/**
 * Manutenção programada (Feature-064): o que chega da LeadForge, quando o
 * pop-up abre, como a ciência é gravada e o texto da data em Brasília.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  communicationsSchema,
  getCommunications,
  resetCommunicationsCache,
  type Communications,
} from "./leadforge";
import { maintenanceWindowText } from "./maintenance-text";
import {
  applyReceipts,
  countMaintenanceReceipts,
  recordMaintenanceReceipt,
  type ReceiptKind,
} from "./service";

const ENV = {
  LEADFORGE_BRIDGE_URL: "https://leadforgedigital.com.br/",
  LEGISPRO_PLATFORM_SECRET: "x".repeat(40),
};

const aviso = (
  id: string,
  over: Partial<Communications["maintenance"][number]> = {},
): Communications["maintenance"][number] => ({
  id,
  title: `Manutenção ${id}`,
  body: "O sistema fica fora do ar.",
  startsAt: "2026-12-02T01:00:00.000Z",
  endsAt: "2026-12-02T02:30:00.000Z",
  showPopup: true,
  publishedAt: "2026-11-30T12:00:00.000Z",
  live: true,
  ...over,
});

const data = (maintenance: Communications["maintenance"]): Communications => ({
  announcements: [],
  news: [],
  maintenance,
});

beforeEach(() => resetCommunicationsCache());

describe("ponte: avisos de manutenção", () => {
  it("sem o campo `live` (LeadForge anterior ao histórico) vale como vigente", () => {
    const { live: _live, ...semLive } = aviso("m1");
    const parsed = communicationsSchema.parse({
      announcements: [],
      news: [],
      maintenance: [semLive],
    });
    expect(parsed.maintenance[0]?.live).toBe(true);
  });

  it("LeadForge sem a Feature-064 (sem a chave) vira lista vazia", () => {
    const parsed = communicationsSchema.parse({ announcements: [], news: [] });
    expect(parsed.maintenance).toEqual([]);
  });

  it("item fora do formato cai sozinho; anúncios e o resto ficam", async () => {
    const payload = {
      announcements: [
        {
          id: "f1",
          format: "STRIP",
          title: "Faixa",
          body: "x",
          linkLabel: null,
          linkUrl: null,
          frameHtml: null,
        },
      ],
      news: [],
      maintenance: [
        aviso("m1"),
        { ...aviso("m2"), startsAt: "amanhã às 22h" },
        { ...aviso("m3"), id: "id com espaço" },
        { ...aviso("m4"), showPopup: "sim" },
      ],
    };
    const out = await getCommunications("org-abc12345", {
      env: ENV,
      fetchImpl: vi.fn(
        async () => new Response(JSON.stringify(payload), { status: 200 }),
      ),
      now: 0,
    });
    expect(out.announcements.map((a) => a.id)).toEqual(["f1"]);
    expect(out.maintenance.map((m) => m.id)).toEqual(["m1"]);
  });

  it("lista que não é lista não derruba a resposta", () => {
    const parsed = communicationsSchema.parse({
      announcements: [],
      news: [],
      maintenance: "oi",
    });
    expect(parsed.maintenance).toEqual([]);
  });
});

describe("applyReceipts: pop-up e histórico", () => {
  it("abre o primeiro com pop-up que o usuário ainda não viu", () => {
    const out = applyReceipts(data([aviso("m1"), aviso("m2")]), new Map());
    expect(out.maintenancePopup?.id).toBe("m1");
    expect(out.maintenance.map((m) => [m.id, m.seen, m.acknowledged])).toEqual([
      ["m1", false, false],
      ["m2", false, false],
    ]);
  });

  it("visto não abre de novo (recarga, outra tela, outro login); fica no histórico como pendente", () => {
    const receipts = new Map<string, ReceiptKind>([["m1", "seen"]]);
    const out = applyReceipts(data([aviso("m1")]), receipts);
    expect(out.maintenancePopup).toBeNull();
    expect(out.maintenance[0]).toMatchObject({
      id: "m1",
      seen: true,
      acknowledged: false,
    });
  });

  it("com ciência, não abre e o histórico mostra a confirmação", () => {
    const receipts = new Map<string, ReceiptKind>([["m1", "acknowledged"]]);
    const out = applyReceipts(data([aviso("m1"), aviso("m2")]), receipts);
    expect(out.maintenancePopup?.id).toBe("m2");
    expect(out.maintenance[0]).toMatchObject({
      seen: true,
      acknowledged: true,
    });
  });

  it("desativado ou expirado (live false) nunca abre, mas fica no histórico", () => {
    const out = applyReceipts(
      data([aviso("m1", { live: false }), aviso("m2")]),
      new Map(),
    );
    expect(out.maintenancePopup?.id).toBe("m2");
    expect(out.maintenance.map((m) => [m.id, m.live])).toEqual([
      ["m1", false],
      ["m2", true],
    ]);
  });

  it("sem pop-up (showPopup false) vai só para o histórico", () => {
    const out = applyReceipts(
      data([aviso("m1", { showPopup: false })]),
      new Map(),
    );
    expect(out.maintenancePopup).toBeNull();
    expect(out.maintenance).toHaveLength(1);
  });

  it("anúncios e novidades seguem iguais (nada de manutenção no contador)", () => {
    const out = applyReceipts(data([aviso("m1")]), new Map());
    expect(out.announcements).toEqual([]);
    expect(out.unread).toBe(0);
  });
});

function fakeDb(existing?: "seen" | "acknowledged") {
  const state = { kind: existing };
  const createMany = vi.fn(async ({ data }: { data: { kind: string }[] }) => {
    if (state.kind) return { count: 0 };
    state.kind = data[0]!.kind as "seen" | "acknowledged";
    return { count: 1 };
  });
  const updateMany = vi.fn(
    async ({
      where,
      data,
    }: {
      where: { kind: string };
      data: { kind: string };
    }) => {
      if (state.kind !== where.kind) return { count: 0 };
      state.kind = data.kind as "seen" | "acknowledged";
      return { count: 1 };
    },
  );
  return {
    state,
    createMany,
    updateMany,
    db: { announcementReceipt: { createMany, updateMany } } as never,
  };
}

const base = {
  tenantId: "t1",
  userId: 7,
  id: "m1",
  allowed: new Set(["m1"]),
};

describe("recordMaintenanceReceipt", () => {
  it("id não publicado para o escritório não grava nada", async () => {
    const f = fakeDb();
    expect(
      await recordMaintenanceReceipt(f.db, {
        ...base,
        id: "de-outro-escritorio",
        kind: "acknowledged",
      }),
    ).toBe(false);
    expect(f.createMany).not.toHaveBeenCalled();
  });

  it("visto e depois ciência: sobe de seen para acknowledged", async () => {
    const f = fakeDb();
    expect(
      await recordMaintenanceReceipt(f.db, { ...base, kind: "seen" }),
    ).toBe(true);
    expect(
      await recordMaintenanceReceipt(f.db, { ...base, kind: "acknowledged" }),
    ).toBe(true);
    expect(f.state.kind).toBe("acknowledged");
  });

  it("só para a frente: 'visto' em outro dispositivo não rebaixa a ciência", async () => {
    const f = fakeDb("acknowledged");
    expect(
      await recordMaintenanceReceipt(f.db, { ...base, kind: "seen" }),
    ).toBe(false);
    expect(f.updateMany).not.toHaveBeenCalled();
    expect(f.state.kind).toBe("acknowledged");
  });

  it("ciência repetida (duplo clique, outro dispositivo) não muda nada", async () => {
    const f = fakeDb("acknowledged");
    expect(
      await recordMaintenanceReceipt(f.db, { ...base, kind: "acknowledged" }),
    ).toBe(false);
    expect(f.state.kind).toBe("acknowledged");
  });

  it("fechar sem ter sido marcado como visto grava a ciência direto", async () => {
    const f = fakeDb();
    await recordMaintenanceReceipt(f.db, { ...base, kind: "acknowledged" });
    expect(f.state.kind).toBe("acknowledged");
  });
});

describe("countMaintenanceReceipts", () => {
  it("alcançados = vistos + confirmados; ids sem recibo saem zerados", async () => {
    const groupBy = vi.fn(async () => [
      { announcementId: "m1", kind: "seen", _count: { _all: 3 } },
      { announcementId: "m1", kind: "acknowledged", _count: { _all: 5 } },
    ]);
    const out = await countMaintenanceReceipts(
      { announcementReceipt: { groupBy } } as never,
      ["m1", "m2"],
    );
    expect(out).toEqual([
      { id: "m1", reached: 8, acknowledged: 5 },
      { id: "m2", reached: 0, acknowledged: 0 },
    ]);
  });
});

describe("maintenanceWindowText (horário de Brasília)", () => {
  it("mesmo dia em São Paulo, mesmo atravessando a meia-noite UTC", () => {
    // 22:00–23:30 em SP = 01:00–02:30 UTC do dia seguinte.
    expect(
      maintenanceWindowText(
        "2026-12-02T01:00:00.000Z",
        "2026-12-02T02:30:00.000Z",
      ),
    ).toBe(
      "Terça-feira, 1 de dezembro de 2026, das 22:00 às 23:30 (horário de Brasília)",
    );
  });

  it("dias diferentes", () => {
    expect(
      maintenanceWindowText(
        "2026-12-02T01:00:00.000Z",
        "2026-12-02T05:00:00.000Z",
      ),
    ).toBe("De 01/12/2026 22:00 até 02/12/2026 02:00 (horário de Brasília)");
  });

  it("sem previsão de fim", () => {
    expect(maintenanceWindowText("2026-12-02T01:00:00.000Z", null)).toBe(
      "Terça-feira, 1 de dezembro de 2026, a partir das 22:00 (horário de Brasília)",
    );
  });

  it("data inválida não vira texto", () => {
    expect(maintenanceWindowText("x", null)).toBe("");
  });
});
