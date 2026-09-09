import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { transferResponsibilitiesSchema } from "@/lib/users/validation";
import { transferResponsibilities } from "@/lib/users/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Move ações/processos/prazos/audiências/acordos/atendimentos para outro usuário (Épico 37/38). */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("users", "MANAGE");
    const { id } = await params;
    const numId = parsePositiveId(id);
    const body = await req.json();
    const parsed = transferResponsibilitiesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 },
      );
    }
    const result = await transferResponsibilities(
      numId,
      parsed.data.toUserId,
      parsed.data.items,
      user.id,
      tenant.tenantId,
    );
    return NextResponse.json({ result });
  } catch (error) {
    return handleApiError(error);
  }
}
