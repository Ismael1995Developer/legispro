import { NextRequest, NextResponse } from "next/server";
import { processGrantFor } from "@/lib/acoes/process-scope";
import { legalActionWhere } from "@/lib/dashboard/access";
import { requireTenantPermission } from "@/lib/tenant/context";
import { scopeContextFor } from "@/lib/permissions/repository";
import type { ScopeContext } from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import { createLegalAction, listLegalActions } from "@/lib/acoes/repository";
import { canManageActionStages } from "@/lib/acoes/stage-repository";
import { actionUiGrants } from "@/lib/acoes/ui-grants";
import {
  createLegalActionSchema,
  legalActionFiltersSchema,
} from "@/lib/acoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { user, scope, tenant } = await requireTenantPermission(
      "actions",
      "VIEW",
    );
    const raw = Object.fromEntries(new URL(req.url).searchParams.entries());
    const parsed = legalActionFiltersSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Filtros inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const ctx: ScopeContext = await scopeContextFor(
      user.id,
      scope,
      user.tenantId,
    );
    // A5.1B: escopo da ação E do processo ligado a ela.
    const processes = await processGrantFor(user);
    // A5.1C: "Minhas ações" usa o id da sessão. É um filtro a mais, somado
    // ao escopo por `AND`: nunca mostra o que o escopo esconde.
    const filters = parsed.data.mine
      ? { ...parsed.data, responsibleId: user.id }
      : parsed.data;
    const [result, grants] = await Promise.all([
      listLegalActions(
        tenant.tenantId,
        filters,
        legalActionWhere({}, { actions: { scope, ctx }, processes }),
      ),
      actionUiGrants(user),
    ]);
    return NextResponse.json({
      ...result,
      ...grants,
      canManageStages: canManageActionStages(user),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("actions", "CREATE");
    const parsed = createLegalActionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const action = await createLegalAction(
      parsed.data,
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ action }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
