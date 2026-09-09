import { NextRequest, NextResponse } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ batchId: string }> };

/** GET /api/painel/dados/historico/[batchId]?tipo=importacao|exportacao — detalhe de um item do histórico. */
export async function GET(req: NextRequest, { params }: Params) {
  try {
    const user = await requireImportAccess();
    const tenant = await resolveTenantContext(user.id);
    const batchId = parsePositiveId((await params).batchId, "Lote");
    const tipo =
      new URL(req.url).searchParams.get("tipo") === "exportacao"
        ? "exportacao"
        : "importacao";
    // Fase 1.2E (MT-4) — GAP CONHECIDO: DataImportBatch/DataExportBatch
    // ainda não têm `tenantId` próprio (ver docs/legispro/
    // MT4_INTEGRATIONS_SECURITY.md); mitigação interina via membership do
    // criador no tenant ativo (mesmo padrão de `requireBatchForEntity`).
    const createdByTenantMember = {
      tenantMemberships: { some: { tenantId: tenant.tenantId, active: true } },
    };

    if (tipo === "exportacao") {
      const batch = await prisma.dataExportBatch.findFirst({
        where: { id: batchId, user: createdByTenantMember },
        include: { user: { select: { name: true } } },
      });
      if (!batch)
        return NextResponse.json(
          { error: "Exportação não encontrada." },
          { status: 404 },
        );
      return NextResponse.json({ tipo, batch });
    }

    const batch = await prisma.dataImportBatch.findFirst({
      where: { id: batchId, user: createdByTenantMember },
      include: { user: { select: { name: true } } },
    });
    if (!batch)
      return NextResponse.json(
        { error: "Importação não encontrada." },
        { status: 404 },
      );
    return NextResponse.json({ tipo, batch });
  } catch (error) {
    return handleApiError(error);
  }
}
