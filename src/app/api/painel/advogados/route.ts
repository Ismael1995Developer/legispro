import { HUMAN_ONLY } from "@/lib/permissions/agent-policy";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { effectiveLegacyRole } from "@/lib/permissions/membership-rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Lista usuários ativos para selects de responsável (processos/audiências).
 * Acessível a qualquer usuário autenticado (≠ /api/painel/usuarios, só admin).
 */
export async function GET() {
  try {
    const user = await requireAuth();
    const tenant = await resolveTenantContext(user);
    // PR 1B: papel do vínculo NESTE escritório, não o `User.role` global.
    const members = await prisma.tenantMembership.findMany({
      where: {
        tenantId: tenant.tenantId,
        active: true,
        user: { active: true, ...HUMAN_ONLY },
      },
      orderBy: { user: { name: "asc" } },
      select: {
        legacyRole: true,
        rbacStatus: true,
        user: { select: { id: true, name: true } },
      },
    });
    const users = members.map((m) => ({
      id: m.user.id,
      name: m.user.name,
      role: effectiveLegacyRole(m),
    }));
    return NextResponse.json({ users });
  } catch (error) {
    return handleApiError(error);
  }
}
