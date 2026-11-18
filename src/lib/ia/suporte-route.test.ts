import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const requireAdmin = vi.fn();
const requireTenant = vi.fn();
vi.mock("@/lib/auth", () => ({
  requireAdmin: () => requireAdmin(),
  AuthError: class AuthError extends Error {
    status = 403;
  },
}));
vi.mock("@/lib/tenant/context", () => ({
  requireTenant: () => requireTenant(),
}));

import { handleIdeaPost, handleSupportPost } from "./suporte-route";
import { rewardText } from "@/components/painel/IndicacoesPagina";

const post = (body: unknown) =>
  new NextRequest("http://x/api/painel/suporte", {
    method: "POST",
    body: JSON.stringify(body),
  });

const chamado = {
  category: "PROBLEM",
  subject: "Agenda não abre",
  description: "Ao clicar em Agenda a tela fica em branco.",
  idempotencyKey: "chave-12345678",
};

beforeEach(() => {
  requireAdmin
    .mockReset()
    .mockResolvedValue({
      id: 7,
      name: "Ana Titular",
      email: "ana@escritorio.test",
    });
  requireTenant.mockReset().mockResolvedValue({
    tenant: { tenantSlug: "org-abc123" },
  });
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.stubEnv("LEADFORGE_BRIDGE_URL", "https://lf.test");
  vi.stubEnv("LEGISPRO_PLATFORM_SECRET", "s".repeat(40));
});

describe("chamado e sugestão pela ponte (Feature-044)", () => {
  it("não ADMIN não envia nada", async () => {
    const { AuthError } = await import("@/lib/auth");
    requireAdmin.mockRejectedValue(new AuthError("negado"));
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await handleSupportPost(post(chamado))).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("corpo inválido: 400 sem chamar a LeadForge", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(
      (await handleSupportPost(post({ ...chamado, subject: "x" }))).status,
    ).toBe(400);
    expect(
      (await handleSupportPost(post({ ...chamado, extra: 1 }))).status,
    ).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("envia com o slug do escritório e quem abriu, com o segredo", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ created: true, request: { id: "r1" } })),
    );
    vi.stubGlobal("fetch", fetchMock);
    const res = await handleSupportPost(post(chamado));
    expect(res.status).toBe(200);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(
      "https://lf.test/api/platform/legispro/suporte?tenantSlug=org-abc123",
    );
    expect(JSON.parse(init.body as string)).toEqual({
      ...chamado,
      requester: { name: "Ana Titular", email: "ana@escritorio.test" },
    });
  });

  it("LeadForge fora do ar ou sem ponte: 503 com aviso, sem detalhe", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("rede");
      }),
    );
    const down = await handleIdeaPost(
      post({
        title: "Exportar agenda",
        description: "Exportar a agenda em PDF.",
      }),
    );
    expect(down.status).toBe(503);
    vi.stubEnv("LEGISPRO_PLATFORM_SECRET", "");
    expect((await handleSupportPost(post(chamado))).status).toBe(503);
  });
});

describe("texto do benefício de indicação", () => {
  it("cobre os quatro tipos", () => {
    expect(
      rewardText({ rewardType: "SEATS", rewardAmount: 2, rewardMonths: 12 }),
    ).toBe("2 usuários extras por 12 meses");
    expect(
      rewardText({
        rewardType: "DISCOUNT",
        rewardAmount: 1000,
        rewardMonths: 3,
      }),
    ).toBe("10% de desconto na mensalidade por 3 meses");
    expect(
      rewardText({
        rewardType: "CREDIT_FIXED",
        rewardAmount: 5000,
        rewardMonths: null,
      }),
    ).toMatch(/crédito de R\$\s?50,00/);
    expect(
      rewardText({
        rewardType: "CREDIT_PERCENT",
        rewardAmount: 1500,
        rewardMonths: null,
      }),
    ).toBe("crédito de 15% do valor pago pelo indicado");
  });
});
