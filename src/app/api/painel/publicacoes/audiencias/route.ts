import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { dashboardAccessFor } from "@/lib/dashboard/access";
import {
  hearingCandidateScope,
  listHearingCandidates,
} from "@/lib/publicacoes/hearing-candidates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  processId: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
});

/**
 * GET /api/painel/publicacoes/audiencias — audiências indicadas no texto das
 * comunicações já gravadas e ainda não registradas ("aguardando
 * confirmação"). Usada pela Agenda e pela ficha do processo.
 *
 * Só leitura do banco local: nenhuma chamada ao fornecedor e nada é criado.
 * Exige ver audiências e ver processos; a comunicação segue o escopo do
 * processo, como na caixa de publicações.
 */
export async function GET(req: NextRequest) {
  try {
    const hearings = await requireTenantPermission("hearings", "VIEW");
    const processes = await requireTenantPermission("processes", "VIEW");
    const parsed = querySchema.safeParse(
      Object.fromEntries(new URL(req.url).searchParams),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Filtros inválidos" }, { status: 400 });
    }
    const scopeWhere = hearingCandidateScope(
      { scope: processes.scope, ctx: processes.scopeCtx },
      { scope: hearings.scope, ctx: hearings.scopeCtx },
    );
    // Nome do cliente só com `clients:VIEW` (e no escopo dele).
    const access = await dashboardAccessFor(processes.user);
    const result = await listHearingCandidates(processes.tenant.tenantId, {
      scopeWhere: scopeWhere ?? undefined,
      clientGrant: access.clients,
      processId: parsed.data.processId,
      limit: parsed.data.limit ?? 50,
    });
    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
