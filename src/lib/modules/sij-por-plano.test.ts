/**
 * Feature-043: o SIJ é módulo de plano (Plus/Premium ou extra no Basic). O
 * bloqueio vale no servidor: cron, configuração e sincronização manual.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const findMany = vi.fn();
const syncSijPublications = vi.fn();
const requireAdmin = vi.fn();
const resolveTenantContext = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    tenant: { findMany: (...a: unknown[]) => findMany(...a) },
    legalActionPipeline: { findMany: vi.fn(async () => []) },
    integrationSyncRun: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
    },
    courtPublication: { count: vi.fn(async () => 0) },
  },
}));
vi.mock("@/lib/publicacoes/sync", () => ({
  syncSijPublications: (...a: unknown[]) => syncSijPublications(...a),
}));
vi.mock("@/lib/sij/config", () => ({
  isSijConfigured: vi.fn(async () => true),
}));
vi.mock("@/lib/sij/oab", () => ({
  getTenantOabSummary: vi.fn(async () => ({ oabs: new Set(), missing: [] })),
}));
vi.mock("@/lib/publicacoes/rules", () => ({
  getAutomationSwitches: vi.fn(async () => ({})),
  savePipelineRules: vi.fn(),
  setAutomationSwitches: vi.fn(),
}));
vi.mock("@/lib/audit", () => ({ recordAudit: vi.fn() }));
vi.mock("@/lib/auth", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/auth")>();
  return { ...real, requireAdmin: () => requireAdmin() };
});
vi.mock("@/lib/tenant/context", () => ({
  resolveTenantContext: (...a: unknown[]) => resolveTenantContext(...a),
}));

import { SIJ_RESOURCE } from "./catalog";
import {
  isResourceEnabled,
  normalizeModuleList,
  parseEntitlements,
} from "./entitlements";
import { POST as cron } from "@/app/api/cron/sij-publications/route";
import {
  GET as sijGet,
  PATCH as sijPatch,
} from "@/app/api/painel/integracoes/sij/route";
import { POST as sincronizar } from "@/app/api/painel/publicacoes/sincronizar/route";

const BASIC = { modules: ["essencial", "processos", "documentos"] };
const PLUS = { modules: ["essencial", "processos", "documentos", "sij"] };

function tenantWith(entitlements: unknown) {
  return {
    tenantId: "t1",
    modules: parseEntitlements(entitlements),
  };
}

beforeEach(() => {
  findMany.mockReset();
  syncSijPublications.mockReset().mockResolvedValue({ status: "OK" });
  requireAdmin.mockReset().mockResolvedValue({ id: 1 });
  resolveTenantContext.mockReset();
  vi.stubEnv("CRON_SECRET", "segredo-do-cron");
});

describe("módulo sij no catálogo", () => {
  it("a ponte aceita sij; Basic sem sij não libera; tenant sem plano libera", () => {
    expect(normalizeModuleList(["essencial", "sij"])).toEqual([
      "essencial",
      "sij",
    ]);
    expect(isResourceEnabled(parseEntitlements(BASIC), SIJ_RESOURCE)).toBe(
      false,
    );
    expect(isResourceEnabled(parseEntitlements(PLUS), SIJ_RESOURCE)).toBe(true);
    expect(isResourceEnabled(parseEntitlements(null), SIJ_RESOURCE)).toBe(true);
  });
});

describe("cron do SIJ", () => {
  it("só sincroniza escritório com o SIJ no plano (ou sem plano)", async () => {
    findMany.mockResolvedValue([
      { id: "antigo", entitlements: null },
      { id: "basic", entitlements: BASIC },
      { id: "plus", entitlements: PLUS },
    ]);
    const res = await cron(
      new NextRequest("http://x/api/cron/sij-publications", {
        method: "POST",
        headers: { "x-cron-secret": "segredo-do-cron" },
      }),
    );
    const body = await res.json();
    const synced = syncSijPublications.mock.calls.map(
      (c) => (c[0] as { tenantId: string }).tenantId,
    );
    expect(synced).toEqual(["antigo", "plus"]);
    expect(body).toMatchObject({ ok: true, succeeded: 2, skipped: 1 });
  });
});

describe("configuração e sincronização manual", () => {
  it("Basic sem o extra: GET avisa fora do plano; alterar e sincronizar dão 403", async () => {
    resolveTenantContext.mockResolvedValue(tenantWith(BASIC));
    expect(await (await sijGet()).json()).toEqual({ entitled: false });
    const patch = await sijPatch(
      new NextRequest("http://x", {
        method: "PATCH",
        body: JSON.stringify({}),
      }),
    );
    expect(patch.status).toBe(403);
    expect((await sincronizar()).status).toBe(403);
    expect(syncSijPublications).not.toHaveBeenCalled();
  });

  it("Plus: GET traz o estado completo", async () => {
    resolveTenantContext.mockResolvedValue(tenantWith(PLUS));
    const body = await (await sijGet()).json();
    expect(body.entitled).toBe(true);
    expect(body).toHaveProperty("pipelines");
  });
});
