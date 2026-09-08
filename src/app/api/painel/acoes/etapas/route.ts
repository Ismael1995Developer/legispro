import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import {
  createLegalActionStage,
  listLegalActionStages,
} from "@/lib/acoes/repository";
import { createLegalActionStageSchema } from "@/lib/acoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requirePermission("actions", "VIEW");
    return NextResponse.json({ stages: await listLegalActionStages() });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAdmin();
    const parsed = createLegalActionStageSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const stage = await createLegalActionStage(parsed.data, user.id);
    return NextResponse.json({ stage }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
