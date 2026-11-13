import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import {
  IaRequestError,
  iaPermissionFor,
  iaRunSchema,
  runIa,
} from "@/lib/ia/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST — executa uma tarefa de IA (Feature-027.5) e devolve a PROPOSTA. Nada é
 * gravado: a tela mostra e a pessoa aplica. A permissão depende da tarefa
 * (resumo exige ver processos; correção e cadastro, cadastrar clientes).
 */
export async function POST(req: NextRequest) {
  try {
    const parsed = iaRunSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    const { resource, action } = iaPermissionFor(parsed.data.task);
    const { tenant } = await requireTenantPermission(resource, action);
    const result = await runIa(parsed.data, tenant);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, code: result.code },
        { status: result.status },
      );
    }
    return NextResponse.json(result.data);
  } catch (error) {
    if (error instanceof IaRequestError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
    return handleApiError(error);
  }
}
