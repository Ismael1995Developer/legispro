import { NextRequest, NextResponse, after } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { assertFullBaseModules } from "@/lib/dados/route-helpers";
import { handleApiError } from "@/lib/api";
import { claimGroupForExecution } from "@/lib/dados/repository";
import { getGroupBatches, runGroupExecution } from "@/lib/dados/full-import";
import { SYNC_ROW_LIMIT } from "@/lib/dados/limits";
import { fullImportConfirmSchema } from "@/lib/dados/validation";
import type { EntityKind } from "@/lib/dados/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ groupId: string }> };

/**
 * POST /api/painel/dados/completo/importar/[groupId]/confirmar — Etapa 6 da
 * importação completa. `blockOnAnyError` (padrão true) bloqueia tudo se
 * qualquer sub-planilha tiver erro, priorizando segurança/preservação dos
 * dados, como pedido para esse modo especificamente.
 */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const user = await requireImportAccess();
    const tenant = await resolveTenantContext(user);
    assertFullBaseModules(tenant);
    const { groupId } = await params;
    const batches = await getGroupBatches(groupId, tenant.tenantId);
    if (batches.length !== 3) {
      return NextResponse.json(
        { error: "Importação completa não encontrada." },
        { status: 404 },
      );
    }
    if (batches.some((b) => b.status !== "VALIDATED")) {
      return NextResponse.json(
        {
          error:
            "Todas as 3 planilhas precisam estar validadas antes de confirmar.",
        },
        { status: 400 },
      );
    }

    const { blockOnAnyError } = fullImportConfirmSchema.parse(
      await req.json().catch(() => ({})),
    );

    // Feature-031.4: as 3 planilhas são reivindicadas juntas, uma única vez.
    if (!(await claimGroupForExecution(groupId, tenant.tenantId, 3))) {
      return NextResponse.json(
        {
          error: "Esta importação já está em processamento ou foi processada.",
        },
        { status: 409 },
      );
    }

    const runsSync = batches.every(
      (b) => b.totalRows <= SYNC_ROW_LIMIT[b.entityType as EntityKind],
    );
    if (runsSync) {
      await runGroupExecution(
        groupId,
        tenant.tenantId,
        user.id,
        blockOnAnyError,
      );
    } else {
      after(() =>
        runGroupExecution(groupId, tenant.tenantId, user.id, blockOnAnyError),
      );
    }

    const updated = await getGroupBatches(groupId, tenant.tenantId);
    return NextResponse.json({ groupId, batches: updated, async: !runsSync });
  } catch (error) {
    return handleApiError(error);
  }
}
