import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { getUserDepartmentIds } from "@/lib/permissions/repository";
import { listActiveDepartmentOptions } from "@/lib/departments/repository";
import { listEligibleResponsibles } from "@/lib/organizacao/departamentos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/painel/organizacao/opcoes?recurso=processes|clients — A5.1A.
 * Para os formulários e filtros: departamentos ativos (principal primeiro),
 * o departamento sugerido para quem está logado e os responsáveis elegíveis
 * (ativos no escritório e com acesso ao recurso). Só leitura: nada é criado
 * aqui (o principal que faltar é criado no cadastro ou pelo backfill).
 */
export async function GET(req: NextRequest) {
  try {
    const recurso = req.nextUrl.searchParams.get("recurso");
    if (recurso !== "processes" && recurso !== "clients") {
      return NextResponse.json({ error: "recurso inválido" }, { status: 400 });
    }
    const { user, tenant } = await requireTenantPermission(recurso, "VIEW");
    const [departments, responsibles, me] = await Promise.all([
      listActiveDepartmentOptions(tenant.tenantId),
      listEligibleResponsibles(tenant.tenantId, recurso),
      // PR 1B: departamentos da pessoa NESTE escritório (vínculo).
      getUserDepartmentIds(user.id, tenant.tenantId),
    ]);
    const active = new Set(departments.map((d) => d.id));
    const mine = me.find((id) => active.has(id));
    const suggestedDepartmentId =
      mine ?? departments.find((d) => d.isPrimary)?.id ?? null;
    return NextResponse.json({
      departments,
      suggestedDepartmentId,
      responsibles,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
