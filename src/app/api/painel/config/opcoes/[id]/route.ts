import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { updateOption, deleteOption } from "@/lib/config/options-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const updateSchema = z.object({
  label: z.string().trim().min(1).max(80).optional(),
  active: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

/** PATCH /api/painel/config/opcoes/[id] — edita rótulo/ativo/ordem (admin). */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    const { id } = await params;
    const parsed = updateSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const option = await updateOption(Number(id), tenant.tenantId, parsed.data);
    return NextResponse.json({ option });
  } catch (error) {
    return handleApiError(error);
  }
}

/** DELETE /api/painel/config/opcoes/[id] — remove um item (admin). */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    const { id } = await params;
    await deleteOption(Number(id), tenant.tenantId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
