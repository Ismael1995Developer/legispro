import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import {
  requireTenantPermission,
  resolveTenantContext,
} from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import {
  createLegalActionStage,
  listLegalActionStages,
} from "@/lib/acoes/repository";
import { createLegalActionStageSchema } from "@/lib/acoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { tenant } = await requireTenantPermission("actions", "VIEW");
    return NextResponse.json({
      stages: await listLegalActionStages(tenant.tenantId),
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
