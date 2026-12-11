import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import {
  handleApiError,
  invalidInputResponse,
  parsePositiveId,
} from "@/lib/api";
import {
  deleteClientFee,
  updateClientFee,
} from "@/lib/processos/client-fee-repository";
import { updateClientFeeSchema } from "@/lib/processos/fee-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "EDIT");
    const { id } = await params;
    const body = await req.json().catch(() => undefined);
    const parsed = updateClientFeeSchema.safeParse(body);
    if (!parsed.success) return invalidInputResponse(parsed.error);
    const fee = await updateClientFee(
      tenant.tenantId,
      parsePositiveId(id, "Honorário"),
      parsed.data,
      user.id,
    );
    return NextResponse.json({ fee });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "DELETE");
    const { id } = await params;
    await deleteClientFee(
      tenant.tenantId,
      parsePositiveId(id, "Honorário"),
      user.id,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
