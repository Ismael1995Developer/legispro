import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  createFeeConfiguration,
  listFeeConfigurations,
} from "@/lib/processos/fee-repository";
import { createFeeConfigurationSchema } from "@/lib/processos/fee-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/processos/[id]/honorarios — lista as configurações. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { tenant } = await requireTenantPermission("processes", "VIEW");
    const processId = parsePositiveId((await params).id, "Processo");
    const fees = await listFeeConfigurations(processId, tenant.tenantId);
    return NextResponse.json({ fees });
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST /api/painel/processos/[id]/honorarios — adiciona uma modalidade
 * (percentual/fixo/recorrente); mais de uma linha permite combinar. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("processes", "EDIT");
    const processId = parsePositiveId((await params).id, "Processo");
    const parsed = createFeeConfigurationSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const fee = await createFeeConfiguration(
      processId,
      tenant.tenantId,
      parsed.data,
      user.id,
    );
    return NextResponse.json({ fee }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
