import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  closePublication,
  getPublication,
  getPublicationScopeRecord,
  linkPublication,
  reopenPublication,
  unlinkPublication,
} from "@/lib/publicacoes/repository";
import { publicationActionSchema } from "@/lib/publicacoes/validation";
import {
  isRecordInScope,
  isRoutedInScope,
} from "@/lib/permissions/scope-filters";
import { getProcessOwner } from "@/lib/processos/process-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { tenant, scope, scopeCtx } = await requireTenantPermission(
      "processes",
      "VIEW",
    );
    const id = parsePositiveId((await params).id, "Publicação");
    const scoped = await getPublicationScopeRecord(id, tenant.tenantId);
    // A5.1B: fora do escopo responde igual a inexistente (não confirma que existe).
    const publication =
      scoped && isRoutedInScope(scope, scoped, scopeCtx)
        ? await getPublication(id, tenant.tenantId)
        : null;
    if (!publication) {
      return NextResponse.json(
        { error: "Publicação não encontrada" },
        { status: 404 },
      );
    }
    return NextResponse.json({ publication });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PATCH — triagem: vincular, desvincular, tratar, descartar ou reabrir. */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
      "processes",
      "EDIT",
    );
    const tenantId = tenant.tenantId;
    const id = parsePositiveId((await params).id, "Publicação");
    // A5.1B: a triagem exige escopo sobre a comunicação.
    const scoped = await getPublicationScopeRecord(id, tenantId);
    if (!scoped || !isRoutedInScope(scope, scoped, scopeCtx)) {
      return NextResponse.json(
        { error: "Publicação não encontrada" },
        { status: 404 },
      );
    }
    const parsed = publicationActionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const body = parsed.data;
    // Vincular a um processo exige escopo sobre o PROCESSO de destino (a
    // caixa nunca vira atalho para um processo protegido).
    if (body.action === "link") {
      const target = await getProcessOwner(body.processId, tenantId);
      if (!target || !isRecordInScope(scope, target, scopeCtx)) {
        return NextResponse.json(
          { error: "Processo não encontrado." },
          { status: 404 },
        );
      }
    }
    const publication =
      body.action === "link"
        ? await linkPublication(id, body.processId, tenantId, user.id)
        : body.action === "unlink"
          ? await unlinkPublication(id, tenantId, user.id)
          : body.action === "reopen"
            ? await reopenPublication(id, tenantId, user.id)
            : await closePublication(
                id,
                body.action === "handle" ? "TRATADA" : "DESCARTADA",
                body.note ?? null,
                tenantId,
                user.id,
              );
    return NextResponse.json({ publication });
  } catch (error) {
    return handleApiError(error);
  }
}
