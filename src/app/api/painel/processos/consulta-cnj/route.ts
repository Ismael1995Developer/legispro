import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import {
  processScopeWhere,
  publicationScopeWhere,
} from "@/lib/permissions/scope-filters";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/api";
import { CnjLookupError, lookupProcessByCnj } from "@/lib/processos/cnj-lookup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/painel/processos/consulta-cnj?cnj=… — Etapa 3A.
 *
 * Para o formulário de novo processo: valida o CNJ (dígito verificador),
 * acusa duplicidade no escritório e devolve o que as comunicações já
 * recebidas pelo escritório informam. Só lê o banco do próprio escritório:
 * nenhuma chamada a fornecedor, nenhuma sincronização.
 */
export async function GET(req: NextRequest) {
  try {
    const { tenant, scope, scopeCtx } = await requireTenantPermission(
      "processes",
      "CREATE",
    );
    const cnj = new URL(req.url).searchParams.get("cnj") ?? "";
    // A5.1B: as comunicações listadas seguem o escopo da caixa.
    const result = await lookupProcessByCnj(
      tenant.tenantId,
      cnj,
      processScopeWhere(scope, scopeCtx),
      prisma,
      publicationScopeWhere(scope, scopeCtx),
    );
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof CnjLookupError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return handleApiError(error);
  }
}
