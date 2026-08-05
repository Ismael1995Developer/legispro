import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { moveLegalAction } from "@/lib/acoes/repository";
import { moveLegalActionSchema } from "@/lib/acoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const user = await requireStaff();
    const parsed = moveLegalActionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Etapa inválida", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const action = await moveLegalAction(
      parsePositiveId((await params).id, "Ação"),
      parsed.data.stageId,
      user.id,
    );
    return NextResponse.json({ action });
  } catch (error) {
    return handleApiError(error);
  }
}
