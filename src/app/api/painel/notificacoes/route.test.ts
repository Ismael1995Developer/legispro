/**
 * Etapa 3C (A5) — rota da Central de notificações: avisos jurídicos do
 * LegisPro para qualquer pessoa do escritório; os da LeadForge seguem só para
 * administrador, com o sujeito da SESSÃO. LeadForge fora do ar não derruba os
 * avisos jurídicos.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const h = vi.hoisted(() => ({
  user: null as null | Record<string, unknown>,
  support: null as null | object,
  fetchNotifications: vi.fn(),
  postNotificationAction: vi.fn(),
  list: vi.fn(),
  count: vi.fn(),
  prefs: vi.fn(),
  update: vi.fn(),
  markAll: vi.fn(),
  setPref: vi.fn(),
}));

vi.mock("@/lib/auth", () => {
  class AuthError extends Error {
    constructor(
      message: string,
      public status = 403,
    ) {
      super(message);
    }
  }
  return {
    AuthError,
    requireAuth: async () => {
      if (!h.user) throw new AuthError("Não autenticado", 401);
      return h.user;
    },
    getSupportContext: async () => h.support,
  };
});
vi.mock("@/lib/api", () => ({
  handleApiError: (error: { status?: number; message?: string }) =>
    Response.json({ error: error.message }, { status: error.status ?? 500 }),
}));
vi.mock("@/lib/tenant/context", () => ({
  resolveTenantContext: async () => ({
    tenantId: "t-a",
    tenantSlug: "org-a",
    modules: null,
  }),
}));
vi.mock("@/lib/ia/leadforge-client", () => ({
  readIaBridgeConfig: () => ({ baseUrl: "https://lf.test", secret: "k" }),
  fetchNotifications: h.fetchNotifications,
  postNotificationAction: h.postNotificationAction,
}));
vi.mock("@/lib/notificacoes/juridicas", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@/lib/notificacoes/juridicas")>();
  return {
    isLegalCategory: original.isLegalCategory,
    LOCAL_ID_PREFIX: original.LOCAL_ID_PREFIX,
    listLegalNotifications: h.list,
    countUnreadLegal: h.count,
    getLegalPreferences: h.prefs,
    updateLegalNotification: h.update,
    markAllLegalRead: h.markAll,
    setLegalPreference: h.setPref,
  };
});
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { GET, POST } from "./route";

const lawyer = {
  id: 7,
  role: "LAWYER",
  mustChangePassword: false,
  adultPending: false,
};
const admin = { ...lawyer, id: 1, role: "ADMIN" };
const local = {
  id: "lp_abc",
  category: "PUBLICACOES",
  critical: false,
  priority: 0,
  title: "Nova publicação",
  body: "x",
  href: "/painel/processos/1",
  createdAt: "2026-12-01T12:00:00.000Z",
  readAt: null,
  archivedAt: null,
};
const remote = {
  ...local,
  id: "cremote1",
  category: "SYSTEM",
  createdAt: "2026-12-01T13:00:00.000Z",
};

const get = (q: string) =>
  GET(new NextRequest(`http://x/api/painel/notificacoes?${q}`));
const post = (body: unknown) =>
  POST(
    new NextRequest("http://x/api/painel/notificacoes", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  h.user = lawyer;
  h.support = null;
  for (const fn of [
    h.fetchNotifications,
    h.postNotificationAction,
    h.list,
    h.count,
    h.prefs,
    h.update,
    h.markAll,
    h.setPref,
  ]) {
    fn.mockReset();
  }
  h.list.mockResolvedValue([local]);
  h.count.mockResolvedValue(2);
  h.prefs.mockResolvedValue([
    { category: "PROCESSOS", enabled: true, locked: false },
  ]);
  h.fetchNotifications.mockResolvedValue({
    ok: true,
    data: { items: [remote], unread: 3 },
  });
  h.postNotificationAction.mockResolvedValue({ ok: true, data: {} });
});

describe("GET /api/painel/notificacoes", () => {
  it("sem sessão: 401", async () => {
    h.user = null;
    expect((await get("modo=lista")).status).toBe(401);
  });

  it("não administrador recebe os avisos jurídicos e a LeadForge não é chamada", async () => {
    const body = await (await get("modo=lista")).json();
    expect(body).toMatchObject({ available: true, items: [local] });
    expect(h.fetchNotifications).not.toHaveBeenCalled();
    expect(h.list).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "t-a", userId: 7, role: "LAWYER" }),
      expect.anything(),
    );
  });

  it("categoria da LeadForge para não administrador: lista vazia, não indisponível", async () => {
    const body = await (await get("modo=lista&categoria=SYSTEM")).json();
    expect(body).toMatchObject({ available: true, items: [] });
    expect(h.list).not.toHaveBeenCalled();
  });

  it("administrador: junta as duas fontes, mais recentes primeiro, sujeito da sessão", async () => {
    h.user = admin;
    const body = await (await get("modo=lista")).json();
    expect(body.items.map((n: { id: string }) => n.id)).toEqual([
      "cremote1",
      "lp_abc",
    ]);
    expect(body.remoteAvailable).toBe(true);
    expect(h.fetchNotifications).toHaveBeenCalledWith(
      expect.anything(),
      "org-a",
      "lp:1",
      { modo: "lista" },
    );
  });

  it("LeadForge fora do ar: avisos jurídicos continuam, com a marca", async () => {
    h.user = admin;
    h.fetchNotifications.mockResolvedValue({
      ok: false,
      status: 503,
      code: "UNREACHABLE",
      error: "x",
    });
    const body = await (await get("modo=lista")).json();
    expect(body).toMatchObject({
      available: true,
      remoteAvailable: false,
      items: [local],
    });
    const only = await (await get("modo=lista&categoria=FINANCIAL")).json();
    expect(only).toEqual({ available: false });
  });

  it("contagem soma as duas fontes só para administrador", async () => {
    expect(await (await get("modo=contagem")).json()).toEqual({
      available: true,
      unread: 2,
    });
    h.user = admin;
    expect(await (await get("modo=contagem")).json()).toEqual({
      available: true,
      unread: 5,
    });
  });

  it("preferências: jurídicas de todos; as da LeadForge só do administrador", async () => {
    h.fetchNotifications.mockResolvedValue({
      ok: true,
      data: {
        items: [{ category: "SYSTEM", enabled: true, locked: true }],
      },
    });
    const pessoa = await (await get("modo=preferencias")).json();
    expect(pessoa.items).toEqual([
      { category: "PROCESSOS", enabled: true, locked: false },
    ]);
    h.user = admin;
    const adm = await (await get("modo=preferencias")).json();
    expect(adm.items.map((p: { category: string }) => p.category)).toEqual([
      "PROCESSOS",
      "SYSTEM",
    ]);
  });

  it("senha temporária ou cadastro pendente: 403", async () => {
    h.user = { ...lawyer, mustChangePassword: true };
    expect((await get("modo=lista")).status).toBe(403);
  });

  it("parâmetros inválidos: 400", async () => {
    expect((await get("modo=tudo")).status).toBe(400);
    expect((await get("categoria=x;drop")).status).toBe(400);
  });
});

describe("POST /api/painel/notificacoes", () => {
  it("marcar aviso jurídico como lido: só da própria pessoa, no escritório da sessão", async () => {
    h.update.mockResolvedValue(true);
    const res = await post({ acao: "ler", id: "lp_abc" });
    expect(res.status).toBe(200);
    expect(h.update).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "t-a", userId: 7 }),
      "lp_abc",
      "ler",
    );
    h.update.mockResolvedValue(false);
    expect((await post({ acao: "arquivar", id: "lp_outra" })).status).toBe(404);
  });

  it("aviso da LeadForge por quem não é administrador: 404, sem chamar a ponte", async () => {
    expect((await post({ acao: "ler", id: "cremote1" })).status).toBe(404);
    expect(h.postNotificationAction).not.toHaveBeenCalled();
  });

  it("ler todas: jurídicas sempre; LeadForge só para administrador", async () => {
    h.markAll.mockResolvedValue(4);
    expect(await (await post({ acao: "ler-todas" })).json()).toMatchObject({
      ok: true,
      updated: 4,
      remoteAvailable: null,
    });
    expect(h.postNotificationAction).not.toHaveBeenCalled();
    h.user = admin;
    await post({ acao: "ler-todas" });
    expect(h.postNotificationAction).toHaveBeenCalledTimes(1);
  });

  it("preferência jurídica grava local; categoria desconhecida de não administrador é recusada", async () => {
    await post({
      acao: "preferencia",
      preferencia: { category: "PUBLICACOES", enabled: false },
    });
    expect(h.setPref).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 7 }),
      "PUBLICACOES",
      false,
    );
    const res = await post({
      acao: "preferencia",
      preferencia: { category: "PROMO", enabled: true },
    });
    expect(res.status).toBe(400);
    expect(h.postNotificationAction).not.toHaveBeenCalled();
  });

  it("modo suporte é somente leitura", async () => {
    h.support = { tenantId: "t-a" };
    expect((await post({ acao: "ler-todas" })).status).toBe(403);
    expect(h.markAll).not.toHaveBeenCalled();
  });
});
