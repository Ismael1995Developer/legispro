import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import {
  signContract,
  listContractsByClient,
} from "@/lib/contracts/repository";
import { signContractSchema } from "@/lib/contracts/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireStaff();
    const clientId = Number(new URL(req.url).searchParams.get("clientId"));
    if (!Number.isInteger(clientId) || clientId <= 0) {
      return NextResponse.json({ error: "Informe clientId" }, { status: 400 });
    }
    return NextResponse.json({
      contracts: await listContractsByClient(clientId),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Assina um novo contrato — dispara automaticamente Ação "Protocolar
 * inicial" + Pré-processo + Lembrete (transacional, ver signContract). */
export async function POST(req: NextRequest) {
  try {
    const user = await requireStaff();
    const parsed = signContractSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const contract = await signContract(parsed.data, user.id);
    return NextResponse.json({ contract }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
