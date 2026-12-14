import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { agentStatusSchema } from "@/lib/users/validation";
import { setAgentStatus } from "@/lib/users/agents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Ativa, suspende ou revoga (definitivo) um agente de IA. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("users", "MANAGE");
    const { id } = await params;
    const numId = parsePositiveId(id);
    const parsed = agentStatusSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Ação inválida" }, { status: 400 });
    }
    const result = await setAgentStatus(
      numId,
      parsed.data.action,
      user,
      tenant.tenantId,
    );
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
