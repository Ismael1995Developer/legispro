/**
 * Bloco A1/A2 — rotas: a flag `SIJ_CENTRAL_SYNC` troca o cron e o botão
 * "Sincronizar" para a ingestão central; a ponte da plataforma exige o
 * segredo, valida o corpo e só redistribui depois de uma ativação.
 * Tudo simulado (sem banco, sem rede).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const syncSijPublications = vi.fn();
const runCentralSijSync = vi.fn();
const redistributeSijForTenant = vi.fn();
const applyPlatformOabAction = vi.fn();
const requireAdmin = vi.fn();
const resolveTenantContext = vi.fn();

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/publicacoes/sync", () => ({
  syncSijPublications: (...a: unknown[]) => syncSijPublications(...a),
}));
vi.mock("@/lib/sij/config", () => ({
  isSijConfigured: vi.fn(async () => true),
}));
vi.mock("@/lib/sij/central-sync", () => ({
  getSijAccounts: () => [
    { key: "platform", config: { token: "t", baseUrl: "https://x" } },
  ],
  runCentralSijSync: (...a: unknown[]) => runCentralSijSync(...a),
  redistributeSijForTenant: (...a: unknown[]) => redistributeSijForTenant(...a),
}));
vi.mock("@/lib/sij/monitored-oab", async (importOriginal) => {
  const real = await importOriginal<typeof import("./monitored-oab")>();
  return {
    ...real,
    applyPlatformOabAction: (...a: unknown[]) => applyPlatformOabAction(...a),
  };
});
vi.mock("@/lib/auth", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/auth")>();
  return { ...real, requireAdmin: () => requireAdmin() };
});
vi.mock("@/lib/tenant/context", () => ({
  resolveTenantContext: (...a: unknown[]) => resolveTenantContext(...a),
}));

import { parseEntitlements } from "@/lib/modules/entitlements";
import { MonitoredOabError } from "./monitored-oab";
import { POST as cron } from "@/app/api/cron/sij-publications/route";
import { POST as sincronizar } from "@/app/api/painel/publicacoes/sincronizar/route";
import { POST as platformOab } from "@/app/api/platform/sij/oabs/[id]/route";

const PLUS = { modules: ["essencial", "processos", "sij"] };
const metrics = {
  apiCalls: 1,
  pages: 1,
  itemsReceived: 3,
  itemsNew: 3,
  itemsChanged: 0,
  itemsInvalid: 0,
  itemsDelivered: 2,
  itemsUnassigned: 1,
  itemsConflict: 0,
  itemsPending: 0,
  tenantsDelivered: 2,
};

beforeEach(() => {
  for (const fn of [
    syncSijPublications,
    runCentralSijSync,
    redistributeSijForTenant,
    applyPlatformOabAction,
    requireAdmin,
    resolveTenantContext,
  ])
    fn.mockReset();
  requireAdmin.mockResolvedValue({ id: 7 });
  resolveTenantContext.mockResolvedValue({
    tenantId: "t1",
    modules: parseEntitlements(PLUS),
  });
  vi.stubEnv("CRON_SECRET", "segredo-do-cron");
  vi.stubEnv("LEGISPRO_PLATFORM_SECRET", "segredo-da-plataforma");
});
afterEach(() => vi.unstubAllEnvs());

const cronRequest = () =>
  new NextRequest("http://x/api/cron/sij-publications", {
    method: "POST",
    headers: { "x-cron-secret": "segredo-do-cron" },
  });

describe("cron com a ingestão central", () => {
  it("flag ligada: uma execução por conta, resposta só com números", async () => {
    vi.stubEnv("SIJ_CENTRAL_SYNC", "1");
    runCentralSijSync.mockResolvedValue({
      accountKey: "platform",
      status: "OK",
      checkpointAdvanced: true,
      metrics,
      tenants: [{ tenantId: "segredo-t1", status: "OK", counters: {} }],
    });
    const res = await cron(cronRequest());
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(runCentralSijSync).toHaveBeenCalledTimes(1);
    expect(syncSijPublications).not.toHaveBeenCalled();
    expect(body).toMatchObject({ ok: true, mode: "central" });
    expect(body.accounts[0]).toMatchObject({
      apiCalls: 1,
      tenantsDelivered: 2,
    });
    // Nenhum identificador de escritório sai na resposta do cron.
    expect(JSON.stringify(body)).not.toContain("segredo-t1");
  });

  it("ingestão FAILED responde 500 para o agendador perceber", async () => {
    vi.stubEnv("SIJ_CENTRAL_SYNC", "1");
    runCentralSijSync.mockResolvedValue({
      accountKey: "platform",
      status: "FAILED",
      checkpointAdvanced: false,
      metrics,
      tenants: [],
    });
    expect((await cron(cronRequest())).status).toBe(500);
  });
});

describe("botão Sincronizar com a ingestão central", () => {
  it("redistribui da área de preparação, sem a sincronização por escritório", async () => {
    vi.stubEnv("SIJ_CENTRAL_SYNC", "1");
    redistributeSijForTenant.mockResolvedValue({
      status: "OK",
      metrics: { ...metrics, apiCalls: 0 },
      tenants: [
        {
          tenantId: "t1",
          status: "OK",
          counters: {
            fetched: 2,
            created: 2,
            updated: 0,
            skipped: 0,
            linked: 1,
            suggested: 0,
            applied: 0,
          },
        },
      ],
      errorMessage: null,
    });
    const res = await sincronizar();
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(redistributeSijForTenant).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "t1", actorId: 7 }),
    );
    expect(syncSijPublications).not.toHaveBeenCalled();
    expect(body.result).toMatchObject({
      status: "OK",
      counters: { created: 2, linked: 1 },
    });
  });

  it("sem OAB ativa no SIJ: 503 com orientação", async () => {
    vi.stubEnv("SIJ_CENTRAL_SYNC", "1");
    redistributeSijForTenant.mockResolvedValue({
      status: "SKIPPED",
      skippedReason: "NO_ACTIVE_OAB",
      metrics,
      tenants: [],
      errorMessage: "x",
    });
    const res = await sincronizar();
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/OAB/);
  });

  it("flag desligada: segue a sincronização por escritório (hoje)", async () => {
    syncSijPublications.mockResolvedValue({ status: "OK", counters: {} });
    await sincronizar();
    expect(syncSijPublications).toHaveBeenCalledTimes(1);
    expect(redistributeSijForTenant).not.toHaveBeenCalled();
  });
});

const platformRequest = (body: unknown, secret = "segredo-da-plataforma") =>
  new Request("http://x/api/platform/sij/oabs/5", {
    method: "POST",
    headers: {
      "x-platform-secret": secret,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
const ctx = { params: Promise.resolve({ id: "5" }) };

describe("ponte da plataforma: decisão sobre a OAB", () => {
  it("sem segredo configurado 503; segredo errado 401", async () => {
    vi.stubEnv("LEGISPRO_PLATFORM_SECRET", "");
    expect((await platformOab(platformRequest({}), ctx)).status).toBe(503);
    vi.stubEnv("LEGISPRO_PLATFORM_SECRET", "segredo-da-plataforma");
    expect((await platformOab(platformRequest({}, "errado"), ctx)).status).toBe(
      401,
    );
    expect(applyPlatformOabAction).not.toHaveBeenCalled();
  });

  it("ativar exige o campo de confirmação e quem executa", async () => {
    const res = await platformOab(
      platformRequest({ action: "activate", actor: "ops" }),
      ctx,
    );
    expect(res.status).toBe(400);
    expect(applyPlatformOabAction).not.toHaveBeenCalled();
  });

  it("ativação redistribui para o escritório; cadastro não", async () => {
    applyPlatformOabAction.mockResolvedValueOnce({
      tenantId: "t9",
      status: "ACTIVE",
      activated: true,
    });
    redistributeSijForTenant.mockResolvedValue({
      status: "OK",
      metrics: { ...metrics, apiCalls: 0, itemsDelivered: 4 },
    });
    const res = await platformOab(
      platformRequest({
        action: "activate",
        actor: "ops",
        confirmVendorActive: true,
      }),
      ctx,
    );
    expect(await res.json()).toMatchObject({
      ok: true,
      status: "ACTIVE",
      redistribution: { status: "OK", delivered: 4 },
    });
    expect(redistributeSijForTenant).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "t9" }),
    );

    redistributeSijForTenant.mockClear();
    applyPlatformOabAction.mockResolvedValueOnce({
      tenantId: "t9",
      status: "REGISTERED",
      activated: false,
    });
    await platformOab(
      platformRequest({ action: "register", actor: "ops" }),
      ctx,
    );
    expect(redistributeSijForTenant).not.toHaveBeenCalled();
  });

  it("erro de regra vira o status e o código do domínio", async () => {
    applyPlatformOabAction.mockRejectedValue(
      new MonitoredOabError("x", 409, "OAB_SHARED_REQUIRES_APPROVAL"),
    );
    const res = await platformOab(
      platformRequest({
        action: "activate",
        actor: "ops",
        confirmVendorActive: true,
      }),
      ctx,
    );
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("OAB_SHARED_REQUIRES_APPROVAL");
  });
});
