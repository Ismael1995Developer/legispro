import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import {
  getTemplate,
  updateTemplate,
  deleteTemplate,
} from "@/lib/documentos/template-repository";
import { updateTemplateSchema } from "@/lib/documentos/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/documentos/modelos/[id] — um modelo. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requirePermission("documents", "VIEW");
    const { id } = await params;
    const template = await getTemplate(Number(id));
    if (!template) {
      return NextResponse.json(
        { error: "Modelo não encontrado." },
        { status: 404 },
      );
    }
    return NextResponse.json({ template });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PATCH /api/painel/documentos/modelos/[id] — edita (inclui ativar/desativar). */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requirePermission("documents", "EDIT");
    const { id } = await params;
    const body = await req.json();

    const parsed = updateTemplateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const template = await updateTemplate(Number(id), parsed.data);
    return NextResponse.json({ template });
  } catch (error) {
    return handleApiError(error);
  }
}

/** DELETE /api/painel/documentos/modelos/[id] — exclui o modelo (admin). */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();
    const { id } = await params;
    await deleteTemplate(Number(id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
