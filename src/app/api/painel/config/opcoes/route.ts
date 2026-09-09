import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth, requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { listOptions, createOption } from "@/lib/config/options-repository";
import { isOptionKind } from "@/lib/config/options";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/config/opcoes?kind=...&active=1 — lista uma das listas. */
export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const tenant = await resolveTenantContext(user.id);
    const { searchParams } = new URL(req.url);
    const kind = searchParams.get("kind") ?? "";
    if (!isOptionKind(kind)) {
      return NextResponse.json({ error: "Lista inválida." }, { status: 400 });
    }
    const activeOnly = searchParams.get("active") === "1";
    const options = await listOptions(kind, tenant.tenantId, { activeOnly });
    return NextResponse.json({ options });
  } catch (error) {
    return handleApiError(error);
  }
}

const createSchema = z.object({
  kind: z.string(),
  label: z.string().trim().min(1, "Informe o nome").max(80),
  value: z.string().trim().max(50).optional(),
});

/** POST /api/painel/config/opcoes — cria um item (admin). */
export async function POST(req: NextRequest) {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    const body = await req.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success || !isOptionKind(parsed.data.kind)) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error?.issues },
        { status: 400 },
      );
    }
    const option = await createOption(parsed.data, tenant.tenantId);
    return NextResponse.json({ option }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
