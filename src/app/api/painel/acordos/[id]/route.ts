import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  deleteAgreement,
  getAgreement,
  updateAgreement,
} from "@/lib/acordos/repository";
import { updateAgreementSchema } from "@/lib/acordos/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requirePermission("agreements", "VIEW");
    const agreement = await getAgreement(
      parsePositiveId((await params).id, "Acordo"),
    );
    if (!agreement) {
      return NextResponse.json(
        { error: "Acordo não encontrado" },
        { status: 404 },
      );
    }
    return NextResponse.json({ agreement });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user } = await requirePermission("agreements", "EDIT");
    const id = parsePositiveId((await params).id, "Acordo");
    const parsed = updateAgreementSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    return NextResponse.json({
      agreement: await updateAgreement(id, parsed.data, user.id),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user } = await requirePermission("agreements", "DELETE");
    await deleteAgreement(
      parsePositiveId((await params).id, "Acordo"),
      user.id,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
