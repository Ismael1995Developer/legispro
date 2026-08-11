import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { protocolProcess } from "@/lib/processos/process-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Transição Pré-processo → Protocolado: informa o CNJ. Ver protocolProcess
 * para o que acontece junto (Ação movida, lembrete resolvido, audit log). */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const user = await requireStaff();
    const id = parsePositiveId((await params).id, "Processo");
    const body = await req.json().catch(() => ({}));
    const processNumber = String(body?.processNumber ?? "");
    const process = await protocolProcess(id, processNumber, user.id);
    return NextResponse.json({ process });
  } catch (error) {
    return handleApiError(error);
  }
}
