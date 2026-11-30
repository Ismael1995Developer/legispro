/**
 * Fluxo comercial do SIJ — rotas (sem banco e sem rede): ponte v1 da LeadForge,
 * onboarding e pedido do escritório. Os serviços são simulados; o que se
 * testa é autenticação, validação, idempotência e respostas.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const confirmActivation = vi.fn();
const confirmRetro = vi.fn();
const closeActivation = vi.fn();
const registerActivation = vi.fn();
const listActivationsForPlatform = vi.fn();
const requestSijActivation = vi.fn();
const redistributeSijForTenant = vi.fn();
const completeMonitoringOnboarding = vi.fn();
const requireAdmin = vi.fn();
const resolveTenantContext = vi.fn();
const commands = new Map<
  string,
  { status: number; body: Record<string, unknown> }
>();

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/sij/activation", async (importOriginal) => {
  const real = await importOriginal<typeof import("./activation")>();
  return {
    ...real,
    confirmActivation: (...a: unknown[]) => confirmActivation(...a),
    confirmRetro: (...a: unknown[]) => confirmRetro(...a),
    closeActivation: (...a: unknown[]) => closeActivation(...a),
    registerActivation: (...a: unknown[]) => registerActivation(...a),
    listActivationsForPlatform: (...a: unknown[]) =>
      listActivationsForPlatform(...a),
    requestSijActivation: (...a: unknown[]) => requestSijActivation(...a),
    withPlatformCommand: async (
      key: string,
      _scope: string,
      run: () => Promise<{ status: number; body: Record<string, unknown> }>,
    ) => {
      const stored = commands.get(key);
      if (stored) return { ...stored, replay: true };
      const result = await run();
      commands.set(key, result);
      return { ...result, replay: false };
    },
  };
});
vi.mock("@/lib/sij/central-sync", () => ({
  redistributeSijForTenant: (...a: unknown[]) => redistributeSijForTenant(...a),
}));
vi.mock("@/lib/sij/onboarding", async (importOriginal) => {
  const real = await importOriginal<typeof import("./onboarding")>();
  return {
    ...real,
    completeMonitoringOnboarding: (...a: unknown[]) =>
      completeMonitoringOnboarding(...a),
  };
});
vi.mock("@/lib/auth", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/auth")>();
  return { ...real, requireAdmin: () => requireAdmin() };
});
vi.mock("@/lib/tenant/context", () => ({
  resolveTenantContext: (...a: unknown[]) => resolveTenantContext(...a),
}));

import { ActivationError } from "./activation";
import { onboardingSchema } from "./onboarding";
import { POST as v1Action } from "@/app/api/platform/sij/v1/activation-requests/[id]/[action]/route";
import { GET as v1List } from "@/app/api/platform/sij/v1/activation-requests/route";
import { POST as tenantRequest } from "@/app/api/painel/integracoes/oabs/[id]/sij/route";
import { POST as onboardingPost } from "@/app/api/painel/monitoramento/onboarding/route";

beforeEach(() => {
  commands.clear();
  for (const fn of [
    confirmActivation,
    confirmRetro,
    closeActivation,
    registerActivation,
    listActivationsForPlatform,
    requestSijActivation,
    redistributeSijForTenant,
    completeMonitoringOnboarding,
    requireAdmin,
    resolveTenantContext,
  ])
    fn.mockReset();
  requireAdmin.mockResolvedValue({ id: 9 });
  resolveTenantContext.mockResolvedValue({ tenantId: "t1" });
  vi.stubEnv("LEGISPRO_PLATFORM_SECRET", "segredo-da-ponte");
});
afterEach(() => vi.unstubAllEnvs());

function v1(
  action: string,
  body: unknown,
  headers: Record<string, string> = {
    "x-platform-secret": "segredo-da-ponte",
    "idempotency-key": "lf-key-0001",
  },
) {
  return v1Action(
    new Request(
      `http://x/api/platform/sij/v1/activation-requests/5/${action}`,
      {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
      },
    ),
    { params: Promise.resolve({ id: "5", action }) },
  );
}

describe("ponte v1 da LeadForge", () => {
  it("segredo errado 401; sem Idempotency-Key 400; ação desconhecida 404", async () => {
    expect(
      (
        await v1(
          "confirm",
          {},
          { "x-platform-secret": "x", "idempotency-key": "lf-key-0001" },
        )
      ).status,
    ).toBe(401);
    expect(
      (await v1("confirm", {}, { "x-platform-secret": "segredo-da-ponte" }))
        .status,
    ).toBe(400);
    expect((await v1("apagar", {})).status).toBe(404);
  });

  it("confirmar exige confirmVendorActive: true; nunca ativa sem isso", async () => {
    const res = await v1("confirm", {
      actor: "ops",
      confirmVendorActive: false,
    });
    expect(res.status).toBe(400);
    expect(confirmActivation).not.toHaveBeenCalled();
  });

  it("confirmação ativa uma vez e redistribui; repetir a chave devolve a mesma resposta", async () => {
    confirmActivation.mockResolvedValue({
      status: "ACTIVATED",
      tenantId: "t1",
      activatedNow: true,
    });
    redistributeSijForTenant.mockResolvedValue({
      metrics: { itemsDelivered: 3 },
    });
    const body = { actor: "ops", confirmVendorActive: true };
    const first = await v1("confirm", body);
    expect(await first.json()).toMatchObject({
      ok: true,
      status: "ACTIVATED",
      delivered: 3,
    });
    const again = await v1("confirm", body);
    expect(again.headers.get("idempotent-replay")).toBe("true");
    expect(confirmActivation).toHaveBeenCalledTimes(1);
    expect(redistributeSijForTenant).toHaveBeenCalledTimes(1);
  });

  it("retroativo pago exige paymentConfirmed: true (pagamento duplicado = mesma chave, sem efeito)", async () => {
    expect((await v1("retro", { actor: "ops" })).status).toBe(400);
    confirmRetro.mockResolvedValue({ retroStatus: "QUEUED" });
    const body = { actor: "ops", paymentConfirmed: true, paymentRef: "MP-1" };
    await v1("retro", body);
    await v1("retro", body);
    expect(confirmRetro).toHaveBeenCalledTimes(1);
  });

  it("suspender, cancelar e falha do fornecedor passam pelo mesmo serviço", async () => {
    closeActivation.mockResolvedValue({
      status: "CANCELLED",
      oabStatus: "NONE",
    });
    for (const [action, body, key] of [
      ["suspend", { actor: "ops" }, "k-suspend-1"],
      ["cancel", { actor: "ops", reason: "pedido do cliente" }, "k-cancel-01"],
      ["failure", { actor: "ops", code: "VENDOR_REJECTED" }, "k-failure-1"],
    ] as const) {
      const res = await v1(action, body, {
        "x-platform-secret": "segredo-da-ponte",
        "idempotency-key": key,
      });
      expect(res.status).toBe(200);
    }
    expect(
      closeActivation.mock.calls.map(
        (c) => (c[1] as { action: string }).action,
      ),
    ).toEqual(["suspend", "cancel", "failure"]);
    expect(
      (
        await v1(
          "failure",
          { actor: "ops", code: "minúsculo" },
          {
            "x-platform-secret": "segredo-da-ponte",
            "idempotency-key": "k-failure-2",
          },
        )
      ).status,
    ).toBe(400);
  });

  it("erro de regra vira o status e o código", async () => {
    confirmActivation.mockRejectedValue(
      new ActivationError("x", 409, "INVALID_TRANSITION"),
    );
    const res = await v1("confirm", {
      actor: "ops",
      confirmVendorActive: true,
    });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("INVALID_TRANSITION");
  });
});

describe("ponte v1: cadastro no fornecedor e reconciliação", () => {
  it("register marca a OAB como cadastrada (não ativa)", async () => {
    registerActivation.mockResolvedValue({
      status: "OPEN",
      oabStatus: "REGISTERED",
    });
    const res = await v1("register", { actor: "ops" });
    expect(await res.json()).toMatchObject({
      ok: true,
      oabStatus: "REGISTERED",
    });
    expect(registerActivation).toHaveBeenCalledWith(5, {
      actor: "ops",
      accountKey: undefined,
    });
    expect(confirmActivation).not.toHaveBeenCalled();
  });

  it("lista filtra por operação e por data de mudança; filtro inválido 400", async () => {
    listActivationsForPlatform.mockResolvedValue([]);
    const get = (q: string) =>
      v1List(
        new NextRequest(
          `http://x/api/platform/sij/v1/activation-requests?${q}`,
          {
            headers: { "x-platform-secret": "segredo-da-ponte" },
          },
        ),
      );
    expect(
      (await get("operation=DEACTIVATE&updatedSince=2026-11-20T00:00:00Z"))
        .status,
    ).toBe(200);
    expect(listActivationsForPlatform).toHaveBeenCalledWith({
      status: undefined,
      operation: "DEACTIVATE",
      updatedSince: new Date("2026-11-20T00:00:00Z"),
    });
    expect((await get("operation=APAGAR")).status).toBe(400);
    expect((await get("updatedSince=ontem")).status).toBe(400);
  });
});

describe("pedido do escritório e onboarding", () => {
  it("Basic sem SIJ: 403 com a oferta de contratação", async () => {
    requestSijActivation.mockRejectedValue(
      new ActivationError("fora do plano", 403, "SIJ_NOT_IN_PLAN", {
        offer: "/painel/configuracoes/upgrade-extras",
      }),
    );
    const res = await tenantRequest(
      new Request("http://x", {
        method: "POST",
        body: JSON.stringify({ retro: true }),
      }),
      { params: Promise.resolve({ id: "3" }) },
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({
      code: "SIJ_NOT_IN_PLAN",
      offer: "/painel/configuracoes/upgrade-extras",
    });
    expect(requestSijActivation).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: "t1",
        monitoredOabId: 3,
        retro: true,
      }),
    );
  });

  it("onboarding: retroativo desmarcado por padrão; corpo inválido 400", async () => {
    expect(onboardingSchema.parse({}).retro).toBe(false);
    expect(onboardingSchema.parse({}).oabs).toEqual([]);
    completeMonitoringOnboarding.mockImplementation(async (_t, _u, raw) =>
      onboardingSchema.parse(raw),
    );
    const bad = await onboardingPost(
      new NextRequest("http://x", {
        method: "POST",
        body: JSON.stringify({ oabs: [{ uf: "RS" }], cpf: "000" }),
      }),
    );
    expect(bad.status).toBe(400);
  });
});
