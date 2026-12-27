import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { processScopeWhere } from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import { fetchPublicacoesComEstado } from "@/lib/djen/client";
import { SIJ_RESOURCE } from "@/lib/modules/catalog";
import { isResourceEnabled } from "@/lib/modules/entitlements";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/publicacoes — intimações/publicações do DJEN (pela OAB).
 * A5.1B: exige `processes:VIEW` (antes bastava o login); quem não vê todos os
 * processos recebe só os itens de processos do seu escopo. Sem a permissão,
 * o DJEN nem é consultado. */
export async function GET(req: NextRequest) {
  try {
    const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
      "processes",
      "VIEW",
    );
    const limit = Math.min(
      50,
      Math.max(5, Number(new URL(req.url).searchParams.get("limit")) || 15),
    );
    // Feature-074.8: o estado distingue "sem resultados" de falha/limite.
    const { publicacoes, estado } = await fetchPublicacoesComEstado(
      tenant.tenantId,
      limit,
    );
    const numbers = publicacoes
      .map((item) => item.processo.replace(/\D/g, ""))
      .filter(Boolean);
    // Fase 1.2E (MT-4) — nunca relacionar um número de publicação a um
    // Processo de OUTRO tenant: mesmo CNJ (improvável, mas não impossível
    // entre escritórios diferentes) nunca deve vazar `processId` alheio.
    const scopeWhere = processScopeWhere(scope, scopeCtx);
    const processes = numbers.length
      ? await prisma.process.findMany({
          where: {
            processNumber: { in: numbers },
            tenantId: tenant.tenantId,
            ...(scopeWhere ? { AND: [scopeWhere] } : {}),
          },
          select: { id: true, processNumber: true },
        })
      : [];
    const ids = new Map(
      processes.map((process) => [process.processNumber, process.id]),
    );
    for (const item of publicacoes) {
      item.processId = ids.get(item.processo.replace(/\D/g, "")) ?? null;
    }
    // Fora do escopo ALL, só o que é de processo visível à pessoa.
    const visible = scopeWhere
      ? publicacoes.filter((item) => item.processId !== null)
      : publicacoes;
    return NextResponse.json({
      publicacoes: visible,
      estado,
      // Só para a tela explicar o que o plano inclui (a consulta é a mesma).
      sijEnabled: isResourceEnabled(tenant.modules, SIJ_RESOURCE),
      canManagePlan: user.role === "ADMIN",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
