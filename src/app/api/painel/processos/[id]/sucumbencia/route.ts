import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { assertProcessInScope } from "@/lib/processos/process-repository";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  getSuccumbencyFee,
  upsertSuccumbencyFee,
} from "@/lib/processos/fee-repository";
import { succumbencyFeeSchema } from "@/lib/processos/fee-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/processos/[id]/sucumbencia — previsão/definição atual. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const access = await requireTenantPermission("processes", "VIEW");
    const { tenant } = access;
    const processId = parsePositiveId((await params).id, "Processo");
    await assertProcessInScope(processId, access);
    const fee = await getSuccumbencyFee(processId, tenant.tenantId);
    return NextResponse.json({ fee });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PUT /api/painel/processos/[id]/sucumbencia — cria ou substitui a previsão
 * (registro único por processo). */
export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const access = await requireTenantPermission("processes", "EDIT");
    const { user, tenant } = access;
    const processId = parsePositiveId((await params).id, "Processo");
    await assertProcessInScope(processId, access);
    const parsed = succumbencyFeeSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const fee = await upsertSuccumbencyFee(
      processId,
      tenant.tenantId,
      parsed.data,
      user.id,
    );
    return NextResponse.json({ fee });
  } catch (error) {
    return handleApiError(error);
  }
}
