import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { rejectOversizedUpload } from "@/lib/uploads/body-limit";
import { LOGO_MAX_BYTES } from "@/lib/documentos/logo-image";
import {
  DocumentBrandingError,
  removeOfficeLogo,
  saveOfficeLogo,
} from "@/lib/documentos/branding-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TOO_LARGE = "Logotipo muito grande (máximo 1 MB).";

/**
 * POST /api/painel/documentos/identidade/logo — envia ou substitui o
 * logotipo (arquivo PNG/JPG em `file`; URL externa não é aceita). Tipo real
 * conferido pelos bytes, dimensões e decodificação validadas, cota de
 * armazenamento reservada. Fica no banco do escritório (`Setting`), não em
 * `public/`: arquivo gravado depois do build não é servido pelo `next start`.
 */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("settings", "EDIT");
    // Folga para o envelope multipart; o arquivo em si é conferido abaixo.
    const tooLarge = rejectOversizedUpload(
      req,
      LOGO_MAX_BYTES + 64 * 1024,
      TOO_LARGE,
    );
    if (tooLarge) return tooLarge;

    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!file || typeof file === "string") {
      throw new DocumentBrandingError("Nenhum arquivo enviado.");
    }
    if (file.size > LOGO_MAX_BYTES) {
      return NextResponse.json({ error: TOO_LARGE }, { status: 413 });
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const view = await saveOfficeLogo(tenant.tenantId, user.id, bytes);
    return NextResponse.json(view);
  } catch (error) {
    return handleApiError(error);
  }
}

/** DELETE — remove o logotipo: os documentos voltam a sair sem imagem. */
export async function DELETE() {
  try {
    const { user, tenant } = await requireTenantPermission("settings", "EDIT");
    return NextResponse.json(await removeOfficeLogo(tenant.tenantId, user.id));
  } catch (error) {
    return handleApiError(error);
  }
}
