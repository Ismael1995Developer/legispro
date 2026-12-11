import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** Exportação: EXPORT + VIEW no servidor, filtros da lista, todas as páginas
 * por cursor e teto de linhas. */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({ listEntryPage: vi.fn() }));
vi.mock("@/lib/financeiro/finance-repository", () => repoMock);

const { GET } = await import("./route");

const row = (id: number) => ({
  id,
  type: "despesa",
  effectiveNature: "despesa_operacional",
  description: `Despesa fictícia ${id}`,
  dueDate: "2027-01-10",
  amount: 10,
  originalAmount: null,
  paidAmount: null,
  paidAt: null,
  remainingAmount: 10,
  status: "pendente",
});

const req = (qs = "") =>
  new NextRequest(`http://localhost/api/painel/financeiro/exportar${qs}`);

describe("GET /api/painel/financeiro/exportar", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    tenantMock.requireTenantPermission.mockResolvedValue({
      user: { id: 1 },
      tenant: { tenantId: "t1" },
    });
  });

  it("exige finance:EXPORT e junta todas as páginas", async () => {
    repoMock.listEntryPage
      .mockResolvedValueOnce({ total: 2, entries: [row(1)], nextCursor: "c1" })
      .mockResolvedValueOnce({ total: 2, entries: [row(2)], nextCursor: null });

    const res = await GET(req("?type=despesa&from=2027-01-01&to=2027-01-31"));

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "finance",
      "EXPORT",
    );
    expect(repoMock.listEntryPage).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ type: "despesa", cursor: "c1", pageSize: 100 }),
      "t1",
    );
    const body = await res.text();
    expect(body).toContain("Despesa fictícia 1");
    expect(body).toContain("Despesa fictícia 2");
  });

  it("sem EXPORT: 403 e nada é lido", async () => {
    tenantMock.requireTenantPermission.mockRejectedValueOnce(
      Object.assign(new Error("Sem permissão"), { status: 403 }),
    );
    const res = await GET(req());
    expect(res.status).toBe(403);
    expect(repoMock.listEntryPage).not.toHaveBeenCalled();
  });

  it("acima do teto pede para filtrar; parâmetro desconhecido é 400", async () => {
    repoMock.listEntryPage.mockResolvedValue({
      total: 50000,
      entries: [],
      nextCursor: "x",
    });
    expect((await GET(req())).status).toBe(400);
    expect((await GET(req("?tenantId=outro"))).status).toBe(400);
  });
});
