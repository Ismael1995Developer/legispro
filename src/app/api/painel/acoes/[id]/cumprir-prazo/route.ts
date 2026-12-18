import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { actionProcessVisible } from "@/lib/acoes/process-scope";
import { requireTenantPermission } from "@/lib/tenant/context";
import { scopeContextFor } from "@/lib/permissions/repository";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { getLegalAction } from "@/lib/acoes/repository";
import { fulfillLegalActionDue } from "@/lib/acoes/fulfill-due";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  /** Etapa em que a pessoa VIU a ação (conflito → 409). */
  fromStageId: z.number().int().positive(),
});

/**
 * POST /api/painel/acoes/:id/cumprir-prazo — prazo cumprido: a ação avança
 * para a próxima etapa, o prazo sai do card e a Agenda registra o compromisso
 * como concluído. Mesma permissão e escopo de "Mover para".
 */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { user, scope, tenant } = await requireTenantPermission(
      "actions",
      "EDIT",
    );
    const id = parsePositiveId((await params).id, "Ação");

    const existing = await getLegalAction(id, tenant.tenantId);
    if (!existing) {
      return NextResponse.json(
        { error: "Ação não encontrada" },
        { status: 404 },
      );
    }
    const scopeContext = await scopeContextFor(user.id, scope, user.tenantId);
    if (
      !isOwnerInScope(scope, existing.responsibleId, scopeContext) ||
      !(await actionProcessVisible(user, existing.processId, tenant.tenantId))
    ) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre esta ação." },
        { status: 403 },
      );
    }

    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
    }
    const result = await fulfillLegalActionDue(
      id,
      tenant.tenantId,
      user.id,
      parsed.data.fromStageId,
    );
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
