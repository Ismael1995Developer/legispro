import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import {
  DocumentBrandingError,
  readDocumentIdentity,
  saveDocumentBranding,
  saveOfficeIdentity,
} from "@/lib/documentos/branding-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/painel/documentos/identidade — identidade do escritório para a
 * prévia e o PDF (texto, identidade visual e logotipo). Quem vê documentos
 * precisa dela para gerá-los e baixá-los. Sempre do tenant da sessão.
 */
export async function GET() {
  try {
    const { tenant } = await requireTenantPermission("documents", "VIEW");
    return NextResponse.json(await readDocumentIdentity(tenant.tenantId));
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * PUT — grava o padrão do escritório: `{ identity?, branding? }`.
 * Configurações → Documentos e identidade visual (`settings:EDIT`).
 * `tenantId` do corpo é ignorado; somente leitura recusa (ação EDIT).
 */
export async function PUT(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("settings", "EDIT");
    const body = (await req.json().catch(() => null)) as {
      identity?: unknown;
      branding?: unknown;
    } | null;
    if (!body || (body.identity === undefined && body.branding === undefined)) {
      throw new DocumentBrandingError("Nada para salvar.");
    }
    let view = null;
    if (body.identity !== undefined) {
      view = await saveOfficeIdentity(tenant.tenantId, user.id, body.identity);
    }
    if (body.branding !== undefined) {
      view = await saveDocumentBranding(
        tenant.tenantId,
        user.id,
        body.branding,
      );
    }
    return NextResponse.json(view);
  } catch (error) {
    return handleApiError(error);
  }
}
