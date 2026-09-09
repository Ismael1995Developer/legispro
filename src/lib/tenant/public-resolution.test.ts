import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Fase 1.2F (AUD-7) — auditoria agressiva de `resolvePublicTenant`: tenta
 * quebrar a resolução domínio → tenant com host spoofing, headers
 * manipuláveis, normalização (maiúsculas/porta/ponto final), e domínio
 * duplicado entre dois tenants (nunca "pegar o primeiro").
 */

const tenantMock = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { tenant: tenantMock } }));

const {
  resolvePublicTenantByHost,
  extractPublicHost,
  resolvePublicTenant,
  PublicTenantResolutionError,
} = await import("./public-resolution");

function tenantRow(id: string, domains: string[]) {
  return { id, slug: id, branding: { domains } };
}

function req(headers: Record<string, string>) {
  return new NextRequest("http://ignored.local/api/website/booking", {
    headers,
  });
}

describe("resolvePublicTenantByHost — resolução domínio → tenant", () => {
  beforeEach(() => vi.clearAllMocks());

  it("host conhecido resolve para o tenant certo", async () => {
    tenantMock.findMany.mockResolvedValue([
      tenantRow("tenant-a", ["a.example.com"]),
      tenantRow("tenant-b", ["b.example.com"]),
    ]);
    const result = await resolvePublicTenantByHost("a.example.com");
    expect(result.tenantId).toBe("tenant-a");
  });

  it("host desconhecido: falha fechada (404), nunca cai num tenant default", async () => {
    tenantMock.findMany.mockResolvedValue([
      tenantRow("tenant-a", ["a.example.com"]),
    ]);
    await expect(
      resolvePublicTenantByHost("nao-cadastrado.example.com"),
    ).rejects.toBeInstanceOf(PublicTenantResolutionError);
  });

  it("host nulo/ausente: falha fechada", async () => {
    await expect(resolvePublicTenantByHost(null)).rejects.toBeInstanceOf(
      PublicTenantResolutionError,
    );
    expect(tenantMock.findMany).not.toHaveBeenCalled();
  });

  it("só considera tenants ACTIVE — a query já filtra por status", async () => {
    tenantMock.findMany.mockResolvedValue([]);
    await expect(
      resolvePublicTenantByHost("a.example.com"),
    ).rejects.toBeInstanceOf(PublicTenantResolutionError);
    expect(tenantMock.findMany.mock.calls[0][0].where).toMatchObject({
      status: "ACTIVE",
    });
  });

  it("domínio duplicado entre DOIS tenants ativos: falha fechada, NUNCA escolhe o primeiro", async () => {
    tenantMock.findMany.mockResolvedValue([
      tenantRow("tenant-a", ["colidiu.example.com"]),
      tenantRow("tenant-b", ["colidiu.example.com"]),
    ]);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      resolvePublicTenantByHost("colidiu.example.com"),
    ).rejects.toBeInstanceOf(PublicTenantResolutionError);
    expect(errorSpy).toHaveBeenCalled(); // registrado para investigação, nunca silencioso
    errorSpy.mockRestore();
  });

  it("subdomain nunca colide por substring — só igualdade exata", async () => {
    tenantMock.findMany.mockResolvedValue([
      tenantRow("tenant-a", ["example.com"]),
    ]);
    await expect(
      resolvePublicTenantByHost("evil.example.com"),
    ).rejects.toBeInstanceOf(PublicTenantResolutionError);
  });

  it("branding null/sem domains nunca quebra a varredura dos outros tenants", async () => {
    tenantMock.findMany.mockResolvedValue([
      { id: "sem-branding", slug: "sem-branding", branding: null },
      { id: "sem-domains", slug: "sem-domains", branding: {} },
      tenantRow("tenant-a", ["a.example.com"]),
    ]);
    const result = await resolvePublicTenantByHost("a.example.com");
    expect(result.tenantId).toBe("tenant-a");
  });
});

describe("normalização do host (AUD-7)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("maiúsculas são normalizadas (Host case-insensitive por definição)", async () => {
    tenantMock.findMany.mockResolvedValue([
      tenantRow("tenant-a", ["a.example.com"]),
    ]);
    const result = await resolvePublicTenantByHost("A.EXAMPLE.COM");
    expect(result.tenantId).toBe("tenant-a");
  });

  it("porta é removida antes de comparar", async () => {
    tenantMock.findMany.mockResolvedValue([
      tenantRow("tenant-a", ["a.example.com"]),
    ]);
    const result = await resolvePublicTenantByHost("a.example.com:3000");
    expect(result.tenantId).toBe("tenant-a");
  });

  it("ponto final (FQDN) é normalizado — a.example.com. === a.example.com", async () => {
    tenantMock.findMany.mockResolvedValue([
      tenantRow("tenant-a", ["a.example.com"]),
    ]);
    const result = await resolvePublicTenantByHost("a.example.com.");
    expect(result.tenantId).toBe("tenant-a");
  });

  it("espaço em volta é removido", async () => {
    tenantMock.findMany.mockResolvedValue([
      tenantRow("tenant-a", ["a.example.com"]),
    ]);
    const result = await resolvePublicTenantByHost("  a.example.com  ");
    expect(result.tenantId).toBe("tenant-a");
  });
});

describe("extractPublicHost — headers manipuláveis pelo visitante (AUD-7)", () => {
  it("prioriza x-forwarded-host sobre host (proxy confiável na frente reescreve host)", () => {
    const host = extractPublicHost(
      req({ host: "interno.local", "x-forwarded-host": "a.example.com" }),
    );
    expect(host).toBe("a.example.com");
  });

  it("sem x-forwarded-host, cai para host cru", () => {
    const host = extractPublicHost(req({ host: "a.example.com" }));
    expect(host).toBe("a.example.com");
  });

  it("x-forwarded-host com lista (múltiplos proxies) usa só o primeiro valor", () => {
    const host = extractPublicHost(
      req({ "x-forwarded-host": "a.example.com, proxy-interno.local" }),
    );
    expect(host).toBe("a.example.com");
  });

  it("nenhum header de host presente: retorna null (nunca inventa um host)", () => {
    const host = extractPublicHost(req({}));
    expect(host).toBeNull();
  });

  it("x-forwarded-host vazio cai para host — nunca resolve para string vazia", () => {
    const host = extractPublicHost(
      req({ "x-forwarded-host": "", host: "a.example.com" }),
    );
    expect(host).toBe("a.example.com");
  });
});

describe("resolvePublicTenant — ponta a ponta (extractPublicHost + resolvePublicTenantByHost)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("um visitante que forja x-forwarded-host para o domínio de outro tenant só resolve o que o header diz — a defesa real é de rede/proxy, documentada em PUBLIC_TENANT_RESOLUTION.md, não neste código", async () => {
    tenantMock.findMany.mockResolvedValue([
      tenantRow("tenant-a", ["a.example.com"]),
      tenantRow("tenant-b", ["b.example.com"]),
    ]);
    const result = await resolvePublicTenant(
      req({ host: "b.example.com", "x-forwarded-host": "a.example.com" }),
    );
    // Documenta o comportamento atual (x-forwarded-host manda) — a proteção
    // contra um cliente malicioso setando esse header diretamente é de
    // borda (só o proxy confiável deve conseguir alcançar o container),
    // nunca deste código sozinho.
    expect(result.tenantId).toBe("tenant-a");
  });
});
