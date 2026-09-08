import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { createLawyer, listLawyers } from "@/lib/parceiros/repository";
import { createLawyerSchema } from "@/lib/parceiros/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/advogados-parceiros — busca advogados parceiros ativos. */
export async function GET(req: NextRequest) {
  try {
    await requirePermission("partners", "VIEW");
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim() || undefined;
    const includeInactive = searchParams.get("includeInactive") === "1";
    const lawyers = await listLawyers(q, !includeInactive);
    return NextResponse.json({ lawyers });
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST /api/painel/advogados-parceiros — cadastra um advogado parceiro. */
export async function POST(req: NextRequest) {
  try {
    const { user } = await requirePermission("partners", "CREATE");
    const parsed = createLawyerSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const lawyer = await createLawyer(parsed.data, user.id);
    return NextResponse.json({ lawyer }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
