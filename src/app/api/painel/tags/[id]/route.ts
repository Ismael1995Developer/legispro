import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { updateTag } from "@/lib/tags/repository";
import { updateTagSchema } from "@/lib/tags/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** PATCH /api/painel/tags/[id] — edita nome/cor ou arquiva/reativa a tag. */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const user = await requireStaff();
    const tenant = await resolveTenantContext(user.id);
    const id = parsePositiveId((await params).id, "Tag");
    const parsed = updateTagSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const tag = await updateTag(id, parsed.data, tenant.tenantId, user.id);
    return NextResponse.json({ tag });
  } catch (error) {
    return handleApiError(error);
  }
}
