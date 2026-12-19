import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  provisionTenant: vi.fn(),
  issueSetPasswordLink: vi.fn(),
  sendTemplatedEmail: vi.fn(),
  OwnerWelcomeEmail: vi.fn((props: unknown) => ({ props })),
  tenantUpdateMany: vi.fn(async () => ({ count: 1 })),
  closeKnown: vi.fn(async () => undefined),
}));
vi.mock("@/lib/auth/birth-date-prompt-repository", () => ({
  closeBirthDatePromptKnownByEmail: mocks.closeKnown,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { tenant: { updateMany: mocks.tenantUpdateMany } },
}));
vi.mock("@/config/env", () => ({
  env: { SITE_URL: "https://legispro.exemplo.test" },
}));
vi.mock("@/lib/platform/provision-tenant", () => ({
  provisionTenant: mocks.provisionTenant,
}));
vi.mock("@/lib/auth/password-reset", () => ({
  SET_PASSWORD_LINK_TTL_MS: 72 * 3_600_000,
  issueSetPasswordLink: mocks.issueSetPasswordLink,
}));
vi.mock("@/lib/email/send-template", () => ({
  sendTemplatedEmail: mocks.sendTemplatedEmail,
}));
vi.mock("@/lib/email/templates/owner-welcome", () => ({
  OwnerWelcomeEmail: mocks.OwnerWelcomeEmail,
}));

import { POST } from "./route";
import type { OwnerWelcomeEmailProps } from "@/lib/email/templates/owner-welcome";

const SECRET = "segredo-de-teste-da-ponte";
const TOKEN = "42." + "a".repeat(43);

function call(
  ownerExtra: Record<string, unknown> = {},
  bodyExtra: Record<string, unknown> = {},
) {
  return POST(
    new NextRequest("http://localhost/api/platform/tenants/x/provision", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-platform-secret": SECRET,
      },
      body: JSON.stringify({
        name: "Escritório Exemplo",
        modules: ["processos"],
        owner: {
          name: "Titular",
          email: "Titular@Exemplo.test",
          ...ownerExtra,
        },
        ...bodyExtra,
      }),
    }),
    { params: Promise.resolve({ slug: "escritorio-exemplo" }) },
  );
}

describe("POST /api/platform/tenants/:slug/provision — boas-vindas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.LEGISPRO_PLATFORM_SECRET = SECRET;
    mocks.issueSetPasswordLink.mockResolvedValue(TOKEN);
    mocks.sendTemplatedEmail.mockResolvedValue({ sent: true, messageId: "m" });
  });

  it("titular novo recebe o link de uso único, sem senha no e-mail nem na resposta", async () => {
    mocks.provisionTenant.mockResolvedValue({
      status: "PROVISIONED",
      tenantId: "t1",
      tenantCreated: true,
      ownerCreated: true,
      ownerUserId: 42,
    });
    const res = await call();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      ok: true,
      slug: "escritorio-exemplo",
      tenantCreated: true,
      ownerCreated: true,
      ownerEmailSent: true,
    });
    expect(JSON.stringify(body)).not.toContain(TOKEN);

    expect(mocks.issueSetPasswordLink).toHaveBeenCalledWith(
      expect.anything(),
      42,
    );
    const sent = mocks.sendTemplatedEmail.mock.calls[0]![0] as { to: string };
    expect(sent.to).toBe("titular@exemplo.test");
    const props = mocks.OwnerWelcomeEmail.mock
      .calls[0]![0] as OwnerWelcomeEmailProps;
    expect(props.setPasswordUrl).toBe(
      `https://legispro.exemplo.test/painel/definir-senha#t=${TOKEN}`,
    );
    expect(props.recoverUrl).toBe(
      "https://legispro.exemplo.test/painel/recuperar-senha",
    );
    expect(props.linkValidHours).toBe(72);
    expect(props).not.toHaveProperty("tempPassword");
  });

  it("titular sem senha recebe acesso pela ponte sem emitir link para definir senha", async () => {
    mocks.provisionTenant.mockResolvedValue({
      status: "PROVISIONED",
      tenantId: "t1",
      tenantCreated: true,
      ownerCreated: true,
      ownerUserId: 42,
    });
    expect((await call({ passwordless: true })).status).toBe(200);
    expect(mocks.provisionTenant.mock.calls[0]![1].owner.passwordless).toBe(
      true,
    );
    expect(mocks.issueSetPasswordLink).not.toHaveBeenCalled();
    expect(mocks.OwnerWelcomeEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        setPasswordUrl: null,
        loginUrl: "https://legispro.exemplo.test/painel/login",
      }),
    );
    expect(mocks.sendTemplatedEmail).toHaveBeenCalledOnce();
  });

  it("Feature-049: repassa a declaração de maioridade do titular; inválida ou futura é ignorada", async () => {
    mocks.provisionTenant.mockResolvedValue({
      status: "PROVISIONED",
      tenantId: "t1",
      tenantCreated: false,
      ownerCreated: false,
      ownerUserId: null,
    });
    await call({
      adultDeclaredAt: "2026-11-20T10:00:00.000Z",
      adultDeclarationVersion: "2026-11",
    });
    expect(mocks.provisionTenant.mock.calls[0]![1].owner).toEqual({
      name: "Titular",
      email: "Titular@Exemplo.test",
      adultDeclaredAt: new Date("2026-11-20T10:00:00.000Z"),
      adultDeclarationVersion: "2026-11",
    });
    for (const adultDeclaredAt of ["ontem", "2999-01-01T00:00:00.000Z", 123]) {
      mocks.provisionTenant.mockClear();
      await call({ adultDeclaredAt });
      expect(mocks.provisionTenant.mock.calls[0]![1].owner).toEqual({
        name: "Titular",
        email: "Titular@Exemplo.test",
      });
    }
  });

  it("Feature-074: grava o fim do teste; null apaga; ausente ou envio atrasado não mexe", async () => {
    const provisioned = (stale = false) => ({
      status: "PROVISIONED",
      tenantId: "t1",
      tenantCreated: false,
      ownerCreated: false,
      ownerUserId: 42,
      stale,
    });
    mocks.provisionTenant.mockResolvedValue(provisioned());
    await call({}, { trialEndsAt: "2026-12-23T13:00:00.000Z" });
    expect(mocks.tenantUpdateMany).toHaveBeenLastCalledWith({
      where: { id: "t1" },
      data: { trialEndsAt: new Date("2026-12-23T13:00:00.000Z") },
    });
    await call({}, { trialEndsAt: null });
    expect(mocks.tenantUpdateMany).toHaveBeenLastCalledWith({
      where: { id: "t1" },
      data: { trialEndsAt: null },
    });
    mocks.tenantUpdateMany.mockClear();
    await call();
    await call({}, { trialEndsAt: "lixo" });
    mocks.provisionTenant.mockResolvedValue(provisioned(true));
    await call({}, { trialEndsAt: "2026-12-30T13:00:00.000Z" });
    expect(mocks.tenantUpdateMany).not.toHaveBeenCalled();
  });

  it("Feature-074: birthDateKnown=true encerra os lembretes do titular; sem a data", async () => {
    mocks.provisionTenant.mockResolvedValue({
      status: "PROVISIONED",
      tenantId: "t1",
      tenantCreated: false,
      ownerCreated: false,
      ownerUserId: null,
    });
    await call({ birthDateKnown: false });
    expect(mocks.closeKnown).not.toHaveBeenCalled();
    await call({ birthDateKnown: true });
    expect(mocks.closeKnown).toHaveBeenCalledWith(
      "titular@exemplo.test",
      expect.any(Date),
    );
    const owner = mocks.provisionTenant.mock.calls.at(-1)![1].owner;
    expect(owner).not.toHaveProperty("birthDate");
    expect(owner).not.toHaveProperty("birthDateKnown");
  });

  it("Feature-074: falha ao gravar o aviso não derruba o provision", async () => {
    mocks.provisionTenant.mockResolvedValue({
      status: "PROVISIONED",
      tenantId: "t1",
      tenantCreated: false,
      ownerCreated: false,
      ownerUserId: 42,
    });
    mocks.tenantUpdateMany.mockRejectedValueOnce(new Error("db"));
    const res = await call({}, { trialEndsAt: "2026-12-23T13:00:00.000Z" });
    expect(res.status).toBe(200);
  });

  it("titular que já existia não recebe link nem e-mail", async () => {
    mocks.provisionTenant.mockResolvedValue({
      status: "PROVISIONED",
      tenantId: "t1",
      tenantCreated: false,
      ownerCreated: false,
      ownerUserId: null,
    });
    const body = await (await call()).json();
    expect(body.ownerEmailSent).toBeNull();
    expect(mocks.issueSetPasswordLink).not.toHaveBeenCalled();
    expect(mocks.sendTemplatedEmail).not.toHaveBeenCalled();
  });

  it("falha no envio é informada (ownerEmailSent: false), sem derrubar a provisão", async () => {
    mocks.provisionTenant.mockResolvedValue({
      status: "PROVISIONED",
      tenantId: "t1",
      tenantCreated: true,
      ownerCreated: true,
      ownerUserId: 42,
    });
    mocks.sendTemplatedEmail.mockResolvedValue({
      sent: false,
      reason: "send-failed",
    });
    const res = await call();
    expect(res.status).toBe(200);
    expect((await res.json()).ownerEmailSent).toBe(false);
  });
});

describe("POST provision — plano e oferta no boas-vindas (Feature-037)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.LEGISPRO_PLATFORM_SECRET = SECRET;
    mocks.issueSetPasswordLink.mockResolvedValue(TOKEN);
    mocks.sendTemplatedEmail.mockResolvedValue({ sent: true, messageId: "m" });
    mocks.provisionTenant.mockResolvedValue({
      status: "PROVISIONED",
      tenantId: "t1",
      tenantCreated: true,
      ownerCreated: true,
      ownerUserId: 42,
    });
  });

  function callWith(plan: unknown) {
    return POST(
      new NextRequest("http://localhost/api/platform/tenants/x/provision", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-platform-secret": SECRET,
        },
        body: JSON.stringify({
          name: "Escritório Exemplo",
          modules: ["processos"],
          owner: { name: "Titular", email: "titular@exemplo.test" },
          plan,
        }),
      }),
      { params: Promise.resolve({ slug: "escritorio-exemplo" }) },
    );
  }

  const upgrade = {
    title: "Conheça o plano Plus",
    priceLabel: "R$ 119,90/mês, a partir da próxima renovação.",
    highlights: ["Usuários: até 5"],
    url: "https://leadforgedigital.com.br/conta/plano?produto=erp_juridico&plano=plus&ciclo=monthly",
    cta: "Quero o Plus",
  };

  it("repassa o plano e a oferta ao template", async () => {
    expect((await callWith({ label: "Basic", upgrade })).status).toBe(200);
    const props = mocks.OwnerWelcomeEmail.mock
      .calls[0][0] as OwnerWelcomeEmailProps;
    expect(props.planLabel).toBe("Basic");
    expect(props.upgrade).toEqual(upgrade);
  });

  it("plano inválido não recusa o provision: e-mail sai sem oferta", async () => {
    expect((await callWith({ label: 3 })).status).toBe(200);
    const props = mocks.OwnerWelcomeEmail.mock
      .calls[0][0] as OwnerWelcomeEmailProps;
    expect(props.planLabel).toBeNull();
    expect(props.upgrade).toBeNull();
  });
});

describe("POST /api/platform/tenants/:slug/provision — limites (Feature-042)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.LEGISPRO_PLATFORM_SECRET = SECRET;
    mocks.issueSetPasswordLink.mockResolvedValue(TOKEN);
    mocks.sendTemplatedEmail.mockResolvedValue({ sent: true, messageId: "m" });
    mocks.provisionTenant.mockResolvedValue({
      status: "PROVISIONED",
      tenantId: "t1",
      tenantCreated: false,
      ownerCreated: false,
      ownerUserId: null,
    });
  });

  const callLimits = (limits: unknown, features?: unknown) =>
    POST(
      new NextRequest("http://localhost/api/platform/tenants/x/provision", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-platform-secret": SECRET,
        },
        body: JSON.stringify({
          name: "Escritório Exemplo",
          modules: ["processos"],
          owner: { name: "Titular", email: "titular@exemplo.test" },
          limits,
          features,
        }),
      }),
      { params: Promise.resolve({ slug: "escritorio-exemplo" }) },
    );

  it("repassa o limite de OABs válido", async () => {
    expect((await callLimits({ djenOabs: 3 })).status).toBe(200);
    expect(mocks.provisionTenant.mock.calls[0][1]).toMatchObject({
      limits: { djenOabs: 3 },
    });
  });

  it("limite inválido não recusa: vale a OAB inclusa (nunca libera a mais)", async () => {
    expect((await callLimits({ djenOabs: 50 })).status).toBe(200);
    expect(mocks.provisionTenant.mock.calls[0][1]).toMatchObject({
      limits: {},
    });
  });

  it("ai_connect: repassa quando válido; ausente ou inválido fica desligado", async () => {
    const sent = async (features?: unknown) => {
      mocks.provisionTenant.mockClear();
      expect((await callLimits({}, features)).status).toBe(200);
      return mocks.provisionTenant.mock.calls[0][1].features;
    };
    expect(await sent(["ai_connect"])).toEqual(["ai_connect"]);
    expect(await sent()).toEqual([]);
    expect(await sent(["outro"])).toEqual([]);
    expect(await sent("ai_connect")).toEqual([]);
  });
});
