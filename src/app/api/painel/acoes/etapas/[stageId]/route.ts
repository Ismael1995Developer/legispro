import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { updateLegalActionStage } from "@/lib/acoes/repository";
import { updateLegalActionStageSchema } from "@/lib/acoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ stageId: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    const parsed = updateLegalActionStageSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const stage = await updateLegalActionStage(
      parsePositiveId((await params).stageId, "Etapa"),
      tenant.tenantId,
      parsed.data,
      user.id,
    );
    return NextResponse.json({ stage });
  } catch (error) {
    return handleApiError(error);
  }
}
