import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import {
  getGeneratedDoc,
  getGeneratedDocOwner,
  deleteGeneratedDoc,
} from "@/lib/documentos/document-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/documentos/[id] — um documento gerado (com conteúdo). */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("documents", "VIEW");
    const { id } = await params;
    const document = await getGeneratedDoc(Number(id));
    if (!document) {
      return NextResponse.json(
        { error: "Documento não encontrado." },
        { status: 404 },
      );
    }
    const owner = await getGeneratedDocOwner(Number(id));
    const departmentPeerIds =
      scope === "DEPARTMENT" ? await getDepartmentPeerIds(user.id) : [];
    if (
      !isOwnerInScope(scope, owner?.processResponsibleLawyerId ?? null, {
        userId: user.id,
        departmentPeerIds,
      })
    ) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este documento." },
        { status: 403 },
      );
    }
    return NextResponse.json({ document });
  } catch (error) {
    return handleApiError(error);
  }
}

/** DELETE /api/painel/documentos/[id] — exclui um documento gerado. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("documents", "DELETE");
    const { id } = await params;

    const owner = await getGeneratedDocOwner(Number(id));
    if (!owner) {
      return NextResponse.json(
        { error: "Documento não encontrado." },
        { status: 404 },
      );
    }
    const departmentPeerIds =
      scope === "DEPARTMENT" ? await getDepartmentPeerIds(user.id) : [];
    if (
      !isOwnerInScope(scope, owner.processResponsibleLawyerId, {
        userId: user.id,
        departmentPeerIds,
      })
    ) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este documento." },
        { status: 403 },
      );
    }

    await deleteGeneratedDoc(Number(id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
