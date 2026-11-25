import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  deleteLegalActionStage,
  updateLegalActionStage,
} from "@/lib/acoes/repository";
import {
  deleteLegalActionStageSchema,
  updateLegalActionStageSchema,
} from "@/lib/acoes/validation";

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
      parsed.data,
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ stage });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Tira a etapa do quadro. Etapa com cadeado (usada pelas regras) continua
 * recusada no repositório. Com ações, `?transferTo=` é obrigatório. */
export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    const transferTo = new URL(req.url).searchParams.get("transferTo");
    const parsed = deleteLegalActionStageSchema.safeParse({
      transferToStageId: transferTo,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const result = await deleteLegalActionStage(
      parsePositiveId((await params).stageId, "Etapa"),
      parsed.data.transferToStageId,
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
