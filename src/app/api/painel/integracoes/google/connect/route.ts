import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { buildAuthUrl, signGoogleOAuthState } from "@/lib/integracoes/google";
import { env } from "@/config/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — inicia o OAuth do Google (redireciona ao consentimento). */
export async function GET() {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    const state = signGoogleOAuthState(user, tenant.tenantId);
    const url = await buildAuthUrl(tenant.tenantId, state);
    if (!url) {
      return NextResponse.redirect(
        new URL(
          "/painel/configuracoes/google-agenda?google=sem_credenciais",
          env.SITE_URL,
        ),
      );
    }
    return NextResponse.redirect(url);
  } catch (error) {
    return handleApiError(error);
  }
}
