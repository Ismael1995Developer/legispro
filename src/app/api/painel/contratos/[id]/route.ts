import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { getContract, updateContract } from "@/lib/contracts/repository";
import { updateContractSchema } from "@/lib/contracts/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requireStaff();
    const contract = await getContract(
      parsePositiveId((await params).id, "Contrato"),
    );
    if (!contract) {
      return NextResponse.json(
        { error: "Contrato não encontrado" },
        { status: 404 },
      );
    }
    return NextResponse.json({ contract });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Só edita os campos do próprio contrato — nunca re-executa a automação
 * (ver comentário em updateContract). */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const user = await requireStaff();
    const id = parsePositiveId((await params).id, "Contrato");
    const parsed = updateContractSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const contract = await updateContract(id, parsed.data, user.id);
    return NextResponse.json({ contract });
  } catch (error) {
    return handleApiError(error);
  }
}
