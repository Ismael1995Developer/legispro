import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { createTag, listTags } from "@/lib/tags/repository";
import { createTagSchema } from "@/lib/tags/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/tags — lista tags (ativas por padrão). */
export async function GET(req: NextRequest) {
  try {
    const user = await requireStaff();
    const tenant = await resolveTenantContext(user.id);
    const includeArchived =
      new URL(req.url).searchParams.get("includeArchived") === "1";
    const tags = await listTags(tenant.tenantId, includeArchived);
    return NextResponse.json({ tags });
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST /api/painel/tags — cria uma tag. */
export async function POST(req: NextRequest) {
  try {
    const user = await requireStaff();
    const tenant = await resolveTenantContext(user.id);
    const parsed = createTagSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const tag = await createTag(parsed.data, tenant.tenantId, user.id);
    return NextResponse.json({ tag }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
