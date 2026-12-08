import { NextRequest, NextResponse } from "next/server";
import { actionProcessVisible } from "@/lib/acoes/process-scope";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { scopeContextFor } from "@/lib/permissions/repository";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import {
  acceptSuggestion,
  getSuggestionForDecision,
  rejectSuggestion,
  revertSuggestion,
} from "@/lib/publicacoes/repository";
import { suggestionDecisionSchema } from "@/lib/publicacoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** POST — aceitar (move a ação) ou recusar uma sugestão de etapa. Mesma
 * permissão e escopo de mover a ação no Kanban (Ações › Editar). */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { user, scope, tenant } = await requireTenantPermission(
      "actions",
      "EDIT",
    );
    const tenantId = tenant.tenantId;
    const id = parsePositiveId((await params).id, "Sugestão");
    const parsed = suggestionDecisionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Decisão inválida" }, { status: 400 });
    }
    const suggestion = await getSuggestionForDecision(id, tenantId);
    const scopeContext = await scopeContextFor(user.id, scope, user.tenantId);
    if (
      !isOwnerInScope(scope, suggestion.action.responsibleId, scopeContext) ||
      !(await actionProcessVisible(
        user,
        suggestion.action.processId,
        tenant.tenantId,
      ))
    ) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre esta ação." },
        { status: 403 },
      );
    }
    const result =
      parsed.data.decision === "accept"
        ? await acceptSuggestion(id, tenantId, user.id)
        : parsed.data.decision === "revert"
          ? await revertSuggestion(id, tenantId, user.id)
          : await rejectSuggestion(id, tenantId, user.id);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
