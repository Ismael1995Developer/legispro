import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import {
  requireTenantPermission,
  resolveTenantContext,
} from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import {
  canManageActionStages,
  createLegalActionStage,
  listLegalActionStages,
} from "@/lib/acoes/stage-repository";
import { createLegalActionStageSchema } from "@/lib/acoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("actions", "VIEW");
    // Contagem por etapa ignora o escopo do usuário — só para quem gerencia
    // etapas (diálogo de exclusão), nunca para os demais.
    const search = new URL(req.url).searchParams;
    const withCounts =
      search.get("withCounts") === "1" && canManageActionStages(user);
    // ?pipelineId=N → só as etapas daquele fluxo (sem: todas do escritório).
    const pipelineId = Number(search.get("pipelineId")) || undefined;
    return NextResponse.json({
      stages: await listLegalActionStages(tenant.tenantId, {
        withCounts,
        pipelineId,
      }),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    const parsed = createLegalActionStageSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const stage = await createLegalActionStage(
      parsed.data,
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ stage }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
