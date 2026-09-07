import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import {
  getGeneratedDoc,
  deleteGeneratedDoc,
} from "@/lib/documentos/document-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/documentos/[id] — um documento gerado (com conteúdo). */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requirePermission("documents", "VIEW");
    const { id } = await params;
    const document = await getGeneratedDoc(Number(id));
    if (!document) {
      return NextResponse.json(
        { error: "Documento não encontrado." },
        { status: 404 },
      );
    }
    return NextResponse.json({ document });
  } catch (error) {
    return handleApiError(error);
  }
}

/** DELETE /api/painel/documentos/[id] — exclui um documento gerado. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    await requirePermission("documents", "DELETE");
    const { id } = await params;
    await deleteGeneratedDoc(Number(id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
