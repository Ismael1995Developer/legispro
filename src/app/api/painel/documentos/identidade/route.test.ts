import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Identidade do escritório para documentos: leitura com `documents:VIEW`,
 * gravação com `settings:EDIT` (o somente leitura é recusado dentro de
 * `requireTenantPermission`, que aqui é simulado). O tenant vem SEMPRE da
 * sessão — `tenantId` no corpo é ignorado.
 */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({
  readDocumentIdentity: vi.fn(),
  saveOfficeIdentity: vi.fn(),
  saveDocumentBranding: vi.fn(),
  saveOfficeLogo: vi.fn(),
  removeOfficeLogo: vi.fn(),
}));
vi.mock("@/lib/documentos/branding-repository", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/documentos/branding-repository")
  >("@/lib/documentos/branding-repository");
  return { ...repoMock, DocumentBrandingError: actual.DocumentBrandingError };
});

const { GET, PUT } = await import("./route");
const logo = await import("./logo/route");

const session = {
  user: { id: 7 },
  scope: "ALL",
  tenant: { tenantId: "tenant-sessao" },
  scopeCtx: { userId: 7, departmentPeerIds: [] },
};

function denied(status: number, message: string) {
  return Object.assign(new Error(message), { status });
}

function put(body: unknown) {
  return new NextRequest("http://localhost/api/painel/documentos/identidade", {
    method: "PUT",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  repoMock.readDocumentIdentity.mockResolvedValue({ ok: true });
  repoMock.saveOfficeIdentity.mockResolvedValue({ ok: true });
  repoMock.saveDocumentBranding.mockResolvedValue({ ok: true });
  repoMock.saveOfficeLogo.mockResolvedValue({ ok: true });
  repoMock.removeOfficeLogo.mockResolvedValue({ ok: true });
});

describe("GET /api/painel/documentos/identidade", () => {
  it("pede documents:VIEW e lê só o tenant da sessão", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(session);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "documents",
      "VIEW",
    );
    expect(repoMock.readDocumentIdentity).toHaveBeenCalledWith("tenant-sessao");
  });

  it("sem permissão: 403 e nada é lido", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      denied(403, "Sem permissão"),
    );
    expect((await GET()).status).toBe(403);
    expect(repoMock.readDocumentIdentity).not.toHaveBeenCalled();
  });
});

describe("PUT /api/painel/documentos/identidade", () => {
  it("pede settings:EDIT; tenantId do corpo é ignorado", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(session);
    const res = await put({
      tenantId: "outro-escritorio",
      identity: { name: "Exemplo" },
      branding: { logoAlign: "center" },
    });
    const out = await PUT(res);
    expect(out.status).toBe(200);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "settings",
      "EDIT",
    );
    expect(repoMock.saveOfficeIdentity).toHaveBeenCalledWith(
      "tenant-sessao",
      7,
      { name: "Exemplo" },
    );
    expect(repoMock.saveDocumentBranding).toHaveBeenCalledWith(
      "tenant-sessao",
      7,
      { logoAlign: "center" },
    );
  });

  it("somente leitura / sem permissão: recusa e não grava", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      denied(403, "Escritório em modo somente leitura"),
    );
    const out = await PUT(put({ identity: { name: "x" } }));
    expect(out.status).toBe(403);
    expect(repoMock.saveOfficeIdentity).not.toHaveBeenCalled();
    expect(repoMock.saveDocumentBranding).not.toHaveBeenCalled();
  });

  it("corpo vazio: 400", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(session);
    expect((await PUT(put({}))).status).toBe(400);
  });
});

describe("POST/DELETE /api/painel/documentos/identidade/logo", () => {
  function upload(file: Blob | string | null) {
    const form = new FormData();
    if (file !== null) form.set("file", file);
    return new NextRequest(
      "http://localhost/api/painel/documentos/identidade/logo",
      { method: "POST", body: form },
    );
  }

  it("pede settings:EDIT e grava no tenant da sessão", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(session);
    const res = await logo.POST(
      upload(new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" })),
    );
    expect(res.status).toBe(200);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "settings",
      "EDIT",
    );
    expect(repoMock.saveOfficeLogo).toHaveBeenCalledWith(
      "tenant-sessao",
      7,
      expect.any(Uint8Array),
    );
  });

  it("URL externa no lugar do arquivo é recusada", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(session);
    const res = await logo.POST(upload("https://exemplo.invalid/logo.png"));
    expect(res.status).toBe(400);
    expect(repoMock.saveOfficeLogo).not.toHaveBeenCalled();
  });

  it("arquivo acima do limite: 413 sem chegar à validação", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(session);
    const res = await logo.POST(
      upload(
        new Blob([new Uint8Array(1024 * 1024 + 1)], { type: "image/png" }),
      ),
    );
    expect(res.status).toBe(413);
    expect(repoMock.saveOfficeLogo).not.toHaveBeenCalled();
  });

  it("somente leitura / sem permissão: envio e remoção recusados", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      denied(403, "Escritório em modo somente leitura"),
    );
    expect(
      (await logo.POST(upload(new Blob([new Uint8Array([1])])))).status,
    ).toBe(403);
    expect((await logo.DELETE()).status).toBe(403);
    expect(repoMock.saveOfficeLogo).not.toHaveBeenCalled();
    expect(repoMock.removeOfficeLogo).not.toHaveBeenCalled();
  });

  it("DELETE remove do tenant da sessão", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(session);
    expect((await logo.DELETE()).status).toBe(200);
    expect(repoMock.removeOfficeLogo).toHaveBeenCalledWith("tenant-sessao", 7);
  });
});
