import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import {
  listAdverseParties,
  createAdverseParty,
  createAdversePartySchema,
} from "@/lib/partes/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/partes-contrarias?q=... — busca partes para reaproveitar. */
export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const tenant = await resolveTenantContext(user.id);
    const q = new URL(req.url).searchParams.get("q") ?? undefined;
    const parties = await listAdverseParties(tenant.tenantId, q);
    return NextResponse.json({ parties });
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST /api/painel/partes-contrarias — cadastra uma nova parte reutilizável. */
export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const tenant = await resolveTenantContext(user.id);
    const parsed = createAdversePartySchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const party = await createAdverseParty(parsed.data, tenant.tenantId);
    return NextResponse.json({ party }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
