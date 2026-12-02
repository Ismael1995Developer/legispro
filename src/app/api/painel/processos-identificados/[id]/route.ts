import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireTenantPermission } from "@/lib/tenant/context";
import {
  isRoutedInScope,
  processScopeWhere,
} from "@/lib/permissions/scope-filters";
import {
  assertDepartmentInTenant,
  assertEligibleResponsible,
} from "@/lib/organizacao/departamentos";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import {
  DiscoveryError,
  claimDiscoveryForProcess,
  getDiscoveryScopeRecord,
  ignoreDiscovery,
  releaseDiscoveryClaim,
  restoreDiscovery,
  routeDiscovery,
} from "@/lib/processos/discovery";
import { linkReceivedCommunications } from "@/lib/processos/cnj-lookup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("ignore") }),
  z.object({ action: z.literal("restore") }),
  z.object({
    action: z.literal("link"),
    processId: z.coerce.number().int().positive(),
  }),
  // A5.1B: revisão autorizada do destino (ex.: OABs de departamentos
  // diferentes). Só quem edita todos os processos.
  z.object({
    action: z.literal("route"),
    departmentId: z.coerce.number().int().positive(),
    responsibleUserId: z.coerce.number().int().positive().nullable().optional(),
  }),
]);

/**
 * PATCH /api/painel/processos-identificados/[id] — Etapa 3B (A4).
 * Ignorar, restaurar ou vincular a um processo já cadastrado. Mesma
 * permissão da triagem da caixa (processes:EDIT). Cadastrar é pelo
 * formulário de processo (A3), nunca aqui.
 */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
      "processes",
      "EDIT",
    );
    const tenantId = tenant.tenantId;
    const id = parsePositiveId((await params).id, "Sugestão");
    const parsed = actionSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    const body = parsed.data;

    // A5.1B: toda decisão exige escopo sobre a sugestão; fora dele, 404.
    const scoped = await getDiscoveryScopeRecord(id, tenantId);
    if (!scoped || !isRoutedInScope(scope, scoped, scopeCtx)) {
      return NextResponse.json(
        { error: "Sugestão não encontrada" },
        { status: 404 },
      );
    }

    if (body.action === "route") {
      if (scope !== "ALL") {
        return NextResponse.json(
          {
            error:
              "Só quem edita todos os processos decide o destino de uma sugestão.",
          },
          { status: 403 },
        );
      }
      await assertDepartmentInTenant(prisma, tenantId, body.departmentId);
      await assertEligibleResponsible(
        prisma,
        tenantId,
        "processes",
        body.responsibleUserId,
      );
      await routeDiscovery(
        id,
        tenantId,
        {
          departmentId: body.departmentId,
          responsibleUserId: body.responsibleUserId ?? null,
        },
        user.id,
      );
      return NextResponse.json({ ok: true });
    }

    if (body.action === "ignore") {
      await ignoreDiscovery(id, tenantId, user.id);
      return NextResponse.json({ ok: true });
    }
    if (body.action === "restore") {
      await restoreDiscovery(id, tenantId, user.id);
      return NextResponse.json({ ok: true });
    }

    // Vincular: o processo precisa ser do escritório e do escopo de quem age.
    const scopeWhere = processScopeWhere(scope, scopeCtx);
    const visible = await prisma.process.findFirst({
      where: { AND: [{ id: body.processId, tenantId }, scopeWhere ?? {}] },
      select: { id: true },
    });
    if (!visible) {
      return NextResponse.json(
        { error: "Processo não encontrado" },
        { status: 404 },
      );
    }
    const { processNumber } = await claimDiscoveryForProcess(
      id,
      tenantId,
      body.processId,
      user.id,
    );
    try {
      const linked = await linkReceivedCommunications(
        tenantId,
        body.processId,
        processNumber,
        user.id,
      );
      return NextResponse.json({ ok: true, linkedCommunications: linked });
    } catch (error) {
      await releaseDiscoveryClaim(id, tenantId);
      throw error;
    }
  } catch (error) {
    if (error instanceof DiscoveryError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
    return handleApiError(error);
  }
}
