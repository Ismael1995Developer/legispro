import { NextRequest, NextResponse, after } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { runExecution } from "@/lib/dados/batch-runner";
import { claimBatchForExecution, getImportBatch } from "@/lib/dados/repository";
import {
  parseBatchId,
  requireBatchForEntity,
  assertEntityModule,
  resolveEntityFromSlug,
} from "@/lib/dados/route-helpers";
import { SYNC_ROW_LIMIT } from "@/lib/dados/limits";
import type { EntityKind } from "@/lib/dados/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ entidade: string; batchId: string }> };

/** POST /api/painel/dados/[entidade]/importar/[batchId]/confirmar — Etapa 6: executa de verdade. */
export async function POST(_req: NextRequest, { params }: Params) {
  try {
    const user = await requireImportAccess();
    const tenant = await resolveTenantContext(user);
    const { entidade, batchId: batchIdParam } = await params;
    const entityType = resolveEntityFromSlug(entidade);
    assertEntityModule(tenant, entityType);
    const batchId = parseBatchId(batchIdParam);
    const batch = await requireBatchForEntity(
      batchId,
      entityType,
      tenant.tenantId,
    );

    if (batch.mode === "VALIDATE_ONLY") {
      return NextResponse.json(
        {
          error:
            'Este lote está no modo "Validar arquivo sem importar" — não pode ser confirmado.',
        },
        { status: 400 },
      );
    }
    if (batch.status !== "VALIDATED") {
      return NextResponse.json(
        {
          error:
            "Este lote ainda não foi validado (ou já foi processado). Rode a validação antes de confirmar.",
        },
        { status: 400 },
      );
    }

    // Feature-031.4: só um pedido executa o lote (clique duplo / reenvio).
    if (!(await claimBatchForExecution(batchId, tenant.tenantId))) {
      return NextResponse.json(
        { error: "Este lote já está em processamento ou foi processado." },
        { status: 409 },
      );
    }

    const runsSync =
      batch.totalRows <= SYNC_ROW_LIMIT[entityType as EntityKind];
    if (runsSync) {
      await runExecution(batchId, tenant.tenantId, user.id);
    } else {
      after(() => runExecution(batchId, tenant.tenantId, user.id));
    }

    const updated = await getImportBatch(batchId, tenant.tenantId);
    return NextResponse.json({ batch: updated, async: !runsSync });
  } catch (error) {
    return handleApiError(error);
  }
}
