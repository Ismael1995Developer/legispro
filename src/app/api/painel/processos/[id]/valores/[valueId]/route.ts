import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { assertProcessInScope } from "@/lib/processos/process-repository";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { updateProcessValue } from "@/lib/processos/value-repository";
import { updateProcessValueSchema } from "@/lib/processos/value-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; valueId: string }> };

/** PATCH — confirmar (opcionalmente atualizando o valor da causa do
 * processo), descartar, reabrir ou editar um valor. */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const access = await requireTenantPermission("processes", "EDIT");
    const { user, tenant } = access;
    const { id, valueId } = await params;
    const processId = parsePositiveId(id, "Processo");
    await assertProcessInScope(processId, access);
    const parsed = updateProcessValueSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 },
      );
    }
    const value = await updateProcessValue(
      processId,
      parsePositiveId(valueId, "Valor"),
      parsed.data,
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ value });
  } catch (error) {
    return handleApiError(error);
  }
}
