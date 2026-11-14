import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { isRateLimited } from "@/lib/rate-limit";
import {
  IaRequestError,
  iaPermissionFor,
  iaRunSchema,
  runIa,
} from "@/lib/ia/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Feature-031.7: cada chamada consome o saldo de tokens do escritório e não
// havia limite. Por usuário, na janela de 10 min (em memória, por instância).
const IA_WINDOW_MS = 10 * 60 * 1000;
const IA_MAX_PER_USER = 30;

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
    const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
      resource,
      action,
    );
    if (
      isRateLimited(
        `ia:user:${tenant.tenantId}:${user.id}`,
        IA_WINDOW_MS,
        IA_MAX_PER_USER,
      )
    ) {
      return NextResponse.json(
        { error: "Muitas solicitações de IA. Tente novamente em instantes." },
        { status: 429 },
      );
    }
    const result = await runIa(parsed.data, tenant, fetch, {
      scope,
      ctx: scopeCtx,
    });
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
