import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { addHearing } from "@/lib/processos/process-repository";
import { createHearingSchema } from "@/lib/processos/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** POST /api/painel/processos/[id]/audiencias — cria uma audiência no processo. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    await requireAuth();
    const { id } = await params;
    const body = await req.json();

    const parsed = createHearingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const hearing = await addHearing(Number(id), parsed.data);
    return NextResponse.json({ hearing }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
