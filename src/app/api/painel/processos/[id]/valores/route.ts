import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { assertProcessInScope } from "@/lib/processos/process-repository";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  createManualValue,
  getProcessValues,
} from "@/lib/processos/value-repository";
import { createProcessValueSchema } from "@/lib/processos/value-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET — valores do processo (origem/conferência) + resumo financeiro
 * somente leitura (acordos e recebido vêm dos módulos donos). O repositório já
 * filtra por escritório; processo de outro escritório responde 404. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const access = await requireTenantPermission("processes", "VIEW");
    const { tenant } = access;
    const processId = parsePositiveId((await params).id, "Processo");
    await assertProcessInScope(processId, access);
    return NextResponse.json(
      await getProcessValues(processId, tenant.tenantId),
    );
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST — valor lançado à mão (nasce CONFIRMADO). */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const access = await requireTenantPermission("processes", "EDIT");
    const { user, tenant } = access;
    const processId = parsePositiveId((await params).id, "Processo");
    await assertProcessInScope(processId, access);
    const parsed = createProcessValueSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 },
      );
    }
    const value = await createManualValue(
      processId,
      parsed.data,
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ value }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
