import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  closePublication,
  getPublication,
  linkPublication,
  reopenPublication,
  unlinkPublication,
} from "@/lib/publicacoes/repository";
import { publicationActionSchema } from "@/lib/publicacoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { tenant } = await requireTenantPermission("processes", "VIEW");
    const id = parsePositiveId((await params).id, "Publicação");
    const publication = await getPublication(id, tenant.tenantId);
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
    const { user, tenant } = await requireTenantPermission("processes", "EDIT");
    const tenantId = tenant.tenantId;
    const id = parsePositiveId((await params).id, "Publicação");
    const parsed = publicationActionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const body = parsed.data;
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
