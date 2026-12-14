import { HUMAN_ONLY } from "@/lib/permissions/agent-policy";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * A5.1C — opções dos filtros do quadro: departamentos ativos e pessoas
 * ativas do escritório. Só nomes, para montar os selects. Escolher uma
 * opção estreita a lista; o escopo continua valendo no GET das ações.
 */
export async function GET() {
  try {
    const { tenant } = await requireTenantPermission("actions", "VIEW");
    const [departments, responsibles] = await Promise.all([
      prisma.department.findMany({
        where: { tenantId: tenant.tenantId, isActive: true },
        orderBy: [{ isPrimary: "desc" }, { name: "asc" }],
        select: { id: true, name: true },
      }),
      prisma.user.findMany({
        where: {
          active: true,
          ...HUMAN_ONLY,
          tenantMemberships: {
            some: { tenantId: tenant.tenantId, active: true },
          },
        },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
    ]);
    return NextResponse.json(
      { departments, responsibles },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
