import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { getConfiguredOab, DJEN_KEYS } from "@/lib/djen/client";
import { setSetting, deleteSetting } from "@/lib/integracoes/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — OAB usada na busca DJEN (configurada ou padrão do escritório). */
export async function GET() {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    return NextResponse.json(await getConfiguredOab(tenant.tenantId));
  } catch (error) {
    return handleApiError(error);
  }
}

const schema = z.object({
  numero: z.string().trim(),
  uf: z.string().trim().length(2).optional(),
});

/** PATCH — define (ou limpa) a OAB da busca DJEN (admin). */
export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    const numero = parsed.data.numero.replace(/\D/g, "");
    if (!numero) {
      // Vazio = volta a usar a OAB do escritório.
      await deleteSetting(DJEN_KEYS.numero, tenant.tenantId);
      await deleteSetting(DJEN_KEYS.uf, tenant.tenantId);
    } else {
      await setSetting(DJEN_KEYS.numero, numero, tenant.tenantId);
      await setSetting(
        DJEN_KEYS.uf,
        (parsed.data.uf || "RS").toUpperCase(),
        tenant.tenantId,
      );
    }
    return NextResponse.json(await getConfiguredOab(tenant.tenantId));
  } catch (error) {
    return handleApiError(error);
  }
}
