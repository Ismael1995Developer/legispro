import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Lista usuários ativos para selects de responsável (processos/audiências).
 * Acessível a qualquer usuário autenticado (≠ /api/painel/usuarios, só admin).
 */
export async function GET() {
  try {
    const user = await requireAuth();
    const tenant = await resolveTenantContext(user.id);
    const users = await prisma.user.findMany({
      where: {
        active: true,
        tenantMemberships: {
          some: { tenantId: tenant.tenantId, active: true },
        },
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true },
    });
    return NextResponse.json({ users });
  } catch (error) {
    return handleApiError(error);
  }
}
