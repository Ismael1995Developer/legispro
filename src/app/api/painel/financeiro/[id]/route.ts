import { NextRequest, NextResponse } from "next/server";
import { requireStaff, requireAdmin } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  getEntry,
  updateEntry,
  deleteEntry,
  deleteTitle,
} from "@/lib/financeiro/finance-repository";
import { updateEntrySchema } from "@/lib/financeiro/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/financeiro/[id] — lançamento + parcelas do título (se houver). */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requireStaff();
    const { id } = await params;
    const result = await getEntry(parsePositiveId(id, "Lançamento"));
    if (!result) {
      return NextResponse.json(
        { error: "Lançamento não encontrado." },
        { status: 404 },
      );
    }
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

/** PATCH /api/painel/financeiro/[id] — edita ou dá baixa/reabre (via `paid`). */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const user = await requireStaff();
    const { id } = await params;
    const body = await req.json();

    const parsed = updateEntrySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const entry = await updateEntry(
      parsePositiveId(id, "Lançamento"),
      parsed.data,
      user.id,
    );
    return NextResponse.json({ entry });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * DELETE /api/painel/financeiro/[id] — exclui o lançamento (restrito a admin).
 * `?scope=title` exclui todas as parcelas do título.
 */
export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const user = await requireAdmin();
    const { id } = await params;
    const { searchParams } = new URL(req.url);
    if (searchParams.get("scope") === "title") {
      await deleteTitle(parsePositiveId(id, "Lançamento"), user.id);
    } else {
      await deleteEntry(parsePositiveId(id, "Lançamento"), user.id);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
