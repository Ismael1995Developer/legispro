import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireStaff } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  deleteLegalAction,
  getLegalAction,
  updateLegalAction,
} from "@/lib/acoes/repository";
import { updateLegalActionSchema } from "@/lib/acoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requireStaff();
    const action = await getLegalAction(
      parsePositiveId((await params).id, "Ação"),
    );
    if (!action) {
      return NextResponse.json(
        { error: "Ação não encontrada" },
        { status: 404 },
      );
    }
    return NextResponse.json({ action });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const user = await requireStaff();
    const parsed = updateLegalActionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const action = await updateLegalAction(
      parsePositiveId((await params).id, "Ação"),
      parsed.data,
      user.id,
    );
    return NextResponse.json({ action });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const user = await requireAdmin();
    await deleteLegalAction(
      parsePositiveId((await params).id, "Ação"),
      user.id,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
