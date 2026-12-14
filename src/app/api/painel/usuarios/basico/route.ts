import { HUMAN_ONLY } from "@/lib/permissions/agent-policy";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Lista enxuta de usuários ativos (id/nome/e-mail) — usada pelos seletores de
 * responsável/participantes da Agenda. Qualquer usuário autenticado pode ler
 * (diferente de `/api/painel/usuarios`, que é a listagem completa, ADMIN-only).
 */
export async function GET() {
  try {
    const user = await requireAuth();
    const tenant = await resolveTenantContext(user);
    const users = await prisma.user.findMany({
      where: {
        active: true,
        ...HUMAN_ONLY,
        tenantMemberships: {
          some: { tenantId: tenant.tenantId, active: true },
        },
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true, avatar: true },
    });
    return NextResponse.json({ users });
  } catch (error) {
    return handleApiError(error);
  }
}
