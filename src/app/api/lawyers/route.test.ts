import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * DECOUPLE-SEC-02 (docs/legispro/decoupling/KARINE_SITE_INVENTORY.md) — esta
 * rota resolvia o tenant corretamente para listar os advogados (filtro por
 * `tenantMemberships`), mas devolvia telefone/WhatsApp/OAB fixos de
 * `LAWYER_CONFIG` (dados pessoais da Karine Paulino) para QUALQUER advogado
 * de QUALQUER tenant. Este arquivo prova que, com dois tenants distintos, um
 * nunca recebe os dados pessoais cadastrados para o outro.
 */

const prismaMock = vi.hoisted(() => ({
  user: { findMany: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const resolvePublicTenantMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/tenant/public-resolution", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/tenant/public-resolution")
  >("@/lib/tenant/public-resolution");
  return {
    ...actual,
    resolvePublicTenant: resolvePublicTenantMock,
  };
});

const { GET } = await import("./route");

function makeRequest() {
  return new NextRequest("http://localhost/api/lawyers");
}

describe("GET /api/lawyers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("tenant B nunca recebe telefone/WhatsApp/OAB cadastrados para o advogado do tenant A", async () => {
    resolvePublicTenantMock.mockResolvedValueOnce({
      tenantId: "tenant-a",
      tenantSlug: "tenant-a",
    });
    prismaMock.user.findMany.mockResolvedValueOnce([
      {
        id: 1,
        name: "Advogado A",
        bio: null,
        avatar: null,
        phone: "(11) 90000-0001",
      },
    ]);
    const resA = await GET(makeRequest());
    const bodyA = await resA.json();
    const lawyerA = bodyA.data.lawyers[0];

    resolvePublicTenantMock.mockResolvedValueOnce({
      tenantId: "tenant-b",
      tenantSlug: "tenant-b",
    });
    prismaMock.user.findMany.mockResolvedValueOnce([
      {
        id: 2,
        name: "Advogado B",
        bio: null,
        avatar: null,
        phone: null,
      },
    ]);
    const resB = await GET(makeRequest());
    const bodyB = await resB.json();
    const lawyerB = bodyB.data.lawyers[0];

    // Cada tenant recebe o telefone do SEU PRÓPRIO advogado — nunca o do outro.
    expect(lawyerA.phone).toBe("(11) 90000-0001");
    expect(lawyerB.phone).not.toBe(lawyerA.phone);
    // Sem telefone cadastrado, o campo é null — nunca herda o de outro tenant.
    expect(lawyerB.phone).toBeNull();

    // Nenhum dos dois tenants recebe o WhatsApp/OAB fixos que antes vinham
    // de LAWYER_CONFIG (dados pessoais da Karine Paulino).
    for (const lawyer of [lawyerA, lawyerB]) {
      expect(lawyer.whatsapp).toBeNull();
      expect(lawyer.oab_number).toBeNull();
      expect(lawyer.oab_state).toBeNull();
    }
  });

  it("consulta o Prisma filtrando estritamente pelo tenantId resolvido", async () => {
    resolvePublicTenantMock.mockResolvedValueOnce({
      tenantId: "tenant-x",
      tenantSlug: "tenant-x",
    });
    prismaMock.user.findMany.mockResolvedValueOnce([]);

    await GET(makeRequest());

    expect(prismaMock.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tenantMemberships: {
            some: { tenantId: "tenant-x", active: true },
          },
        }),
      }),
    );
  });
});
