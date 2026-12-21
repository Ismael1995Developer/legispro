/**
 * Feature-077 — rota do popup dos dados cadastrais: só o titular, fora do
 * modo suporte, nas últimas 48 h do teste e com a LeadForge dizendo que a
 * conta do Google tem dado faltando. Salvar vai à LeadForge e espelha a data
 * de nascimento local; "Preencher depois" esconde por 12 h.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const h = vi.hoisted(() => ({
  user: null as null | Record<string, unknown>,
  support: null as null | object,
  role: "owner",
  readOnly: false,
  trialEndsAt: null as Date | null,
  localBirthDate: null as Date | null,
  saveOwnBirthDate: vi.fn(async () => ({ outcome: "saved" })),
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
    membershipRole: h.role,
    readOnly: h.readOnly,
  }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    tenant: { findUnique: async () => ({ trialEndsAt: h.trialEndsAt }) },
    user: { findUnique: async () => ({ birthDate: h.localBirthDate }) },
  },
}));
vi.mock("@/lib/auth/adult-declaration", () => ({
  saveOwnBirthDate: (...args: unknown[]) => h.saveOwnBirthDate(...(args as [])),
}));

import { GET, POST, PUT } from "./route";

const LF = "http://lf.test";
const HOUR = 3_600_000;
const fetchMock = vi.fn();

function lfView(overrides: Record<string, unknown> = {}) {
  return {
    signupVia: "google",
    intent: "trial",
    trialEndsAt: null,
    required: true,
    profileComplete: false,
    missingFields: ["cpfCnpj", "phone"],
    values: {
      contactName: null,
      personType: null,
      cpfCnpj: null,
      phone: null,
      birthDate: null,
      zipCode: null,
      streetName: null,
      streetNumber: null,
      complement: null,
      neighborhood: null,
      city: null,
      state: null,
    },
    suggestions: { contactName: "Maria Google Exemplo" },
    ...overrides,
  };
}

const req = (method: string, body?: unknown, cookie?: string) =>
  new NextRequest("http://lp.test/api/painel/dados-cadastrais", {
    method,
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const BODY = {
  contactName: "Maria Google Exemplo",
  personType: "PF",
  cpfCnpj: "529.982.247-25",
  phone: "11999990000",
  birthDate: "1990-05-20",
  zipCode: "01001000",
  streetName: "Praça Exemplo",
  streetNumber: "10",
  complement: "",
  neighborhood: "Centro",
  city: "São Paulo",
  state: "SP",
};

beforeEach(() => {
  vi.stubEnv("LEADFORGE_BRIDGE_URL", LF);
  vi.stubEnv("LEGISPRO_PLATFORM_SECRET", "s".repeat(40));
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  h.saveOwnBirthDate.mockClear();
  h.user = { id: 7, membershipId: "m-1", kind: "HUMAN" };
  h.support = null;
  h.role = "owner";
  h.readOnly = false;
  h.trialEndsAt = new Date(Date.now() + 24 * HOUR);
  h.localBirthDate = null;
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("GET /api/painel/dados-cadastrais", () => {
  it("titular, ≤ 2 dias, Google incompleto: abre com o nome do Google", async () => {
    fetchMock.mockResolvedValue(Response.json(lfView()));
    const body = await (await GET(req("GET"))).json();
    expect(body.show).toBe(true);
    expect(body.suggestions.contactName).toBe("Maria Google Exemplo");
    expect(body.birthDateSet).toBe(false);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(
      `${LF}/api/platform/legispro/dados-cadastrais?tenantSlug=org-a`,
    );
    expect((init as RequestInit).method).toBe("GET");
  });

  it("data já informada no LegisPro pré-preenche o campo", async () => {
    h.localBirthDate = new Date("1985-03-10T00:00:00Z");
    fetchMock.mockResolvedValue(Response.json(lfView()));
    const body = await (await GET(req("GET"))).json();
    expect(body.values.birthDate).toBe("1985-03-10");
    expect(body.birthDateSet).toBe(false);
  });

  it("3 dias restantes: não abre e nem pergunta à LeadForge", async () => {
    h.trialEndsAt = new Date(Date.now() + 72 * HOUR);
    expect(await (await GET(req("GET"))).json()).toEqual({ show: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("teste vencido (somente leitura): não abre", async () => {
    h.trialEndsAt = new Date(Date.now() - HOUR);
    h.readOnly = true;
    expect(await (await GET(req("GET"))).json()).toEqual({ show: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("membro que não é titular: nunca abre", async () => {
    h.role = "member";
    expect(await (await GET(req("GET"))).json()).toEqual({ show: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("modo suporte: nunca abre", async () => {
    h.support = { tenantId: "t-a", entryId: "e" };
    h.user = { id: 7, membershipId: null, kind: "HUMAN" };
    expect(await (await GET(req("GET"))).json()).toEqual({ show: false });
    h.user = { id: 7, membershipId: "m-1", kind: "HUMAN" };
    expect(await (await GET(req("GET"))).json()).toEqual({ show: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("cadastro por e-mail e senha: não abre (fluxo inalterado)", async () => {
    fetchMock.mockResolvedValue(
      Response.json(lfView({ signupVia: "password" })),
    );
    expect(await (await GET(req("GET"))).json()).toEqual({ show: false });
  });

  it("dados já completos: não volta a abrir", async () => {
    fetchMock.mockResolvedValue(
      Response.json(lfView({ profileComplete: true, missingFields: [] })),
    );
    expect(await (await GET(req("GET"))).json()).toEqual({ show: false });
  });

  it("'Preencher depois' ativo: não abre", async () => {
    const res = await GET(
      req("GET", undefined, "lp_dados_cadastrais_depois=1"),
    );
    expect(await res.json()).toEqual({ show: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("LeadForge fora do ar: não abre", async () => {
    fetchMock.mockRejectedValue(new Error("rede"));
    expect(await (await GET(req("GET"))).json()).toEqual({ show: false });
  });
});

describe("PUT /api/painel/dados-cadastrais", () => {
  it("envia à LeadForge (PUT) e espelha a data local", async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        lfView({
          profileComplete: true,
          missingFields: [],
          values: { ...lfView().values, birthDate: "1990-05-20" },
        }),
      ),
    );
    const res = await PUT(req("PUT", BODY));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      profileComplete: true,
      missingFields: [],
    });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(
      `${LF}/api/platform/legispro/dados-cadastrais?tenantSlug=org-a`,
    );
    expect((init as RequestInit).method).toBe("PUT");
    expect(JSON.parse(String((init as RequestInit).body))).toMatchObject({
      contactName: "Maria Google Exemplo",
      cpfCnpj: "529.982.247-25",
    });
    expect(
      (init as { headers: Record<string, string> }).headers[
        "x-platform-secret"
      ],
    ).toBe("s".repeat(40));
    expect(h.saveOwnBirthDate).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 7, birthDate: "1990-05-20" }),
    );
  });

  it("CPF em branco não é enviado (a LeadForge mantém o gravado)", async () => {
    fetchMock.mockResolvedValue(
      Response.json(lfView({ profileComplete: true, missingFields: [] })),
    );
    await PUT(req("PUT", { ...BODY, cpfCnpj: "" }));
    const sent = JSON.parse(
      String((fetchMock.mock.calls[0]![1] as RequestInit).body),
    );
    expect(sent).not.toHaveProperty("cpfCnpj");
  });

  it("recusa da LeadForge (400) volta com os campos", async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        { error: "x", fieldErrors: { cpfCnpj: "CPF inválido." } },
        { status: 400 },
      ),
    );
    const res = await PUT(req("PUT", BODY));
    expect(res.status).toBe(400);
    expect((await res.json()).fieldErrors).toEqual({
      cpfCnpj: "CPF inválido.",
    });
    expect(h.saveOwnBirthDate).not.toHaveBeenCalled();
  });

  it("membro que não é titular: 403 sem chamar a LeadForge", async () => {
    h.role = "member";
    expect((await PUT(req("PUT", BODY))).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("campo a mais: 400", async () => {
    expect((await PUT(req("PUT", { ...BODY, userId: 1 }))).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/painel/dados-cadastrais (Preencher depois)", () => {
  it("grava o cookie de 12 h", async () => {
    const res = await POST(req("POST", { op: "depois" }));
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("lp_dados_cadastrais_depois=1");
    expect(cookie).toContain("Max-Age=43200");
    expect(cookie.toLowerCase()).toContain("httponly");
  });
});
