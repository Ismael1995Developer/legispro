import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { monitoringAdminTenant } from "@/lib/publicacoes/admin-context";
import { syncRunsQuerySchema } from "@/lib/publicacoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_PAGE_SIZE = 10;

/**
 * GET — histórico das atualizações do monitoramento jurídico do escritório,
 * paginado e filtrável por situação e origem. Somente leitura; escopado por
 * `tenantId`. `errorMessage` já é gravada sanitizada (nunca token).
 */
export async function GET(req: NextRequest) {
  try {
    const { tenant } = await monitoringAdminTenant({ requireSij: true });
    const parsed = syncRunsQuerySchema.safeParse(
      Object.fromEntries(req.nextUrl.searchParams),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Filtro inválido." }, { status: 400 });
    }
    const { status, trigger } = parsed.data;
    const page = parsed.data.page ?? 1;
    const pageSize = parsed.data.pageSize ?? DEFAULT_PAGE_SIZE;
    const where = {
      tenantId: tenant.tenantId,
      provider: "SIJ",
      ...(status ? { status } : {}),
      ...(trigger ? { trigger } : {}),
    };
    const [total, runs] = await Promise.all([
      prisma.integrationSyncRun.count({ where }),
      prisma.integrationSyncRun.findMany({
        where,
        orderBy: { startedAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          trigger: true,
          status: true,
          startedAt: true,
          finishedAt: true,
          windowFrom: true,
          windowTo: true,
          fetched: true,
          created: true,
          updated: true,
          skipped: true,
          linked: true,
          suggested: true,
          applied: true,
          errorCode: true,
          errorMessage: true,
          triggeredBy: { select: { name: true } },
        },
      }),
    ]);
    return NextResponse.json({ runs, total, page, pageSize });
  } catch (error) {
    return handleApiError(error);
  }
}
