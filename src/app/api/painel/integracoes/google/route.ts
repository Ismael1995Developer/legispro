import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { getGoogleStatus } from "@/lib/integracoes/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — status da integração Google Agenda (admin). As credenciais do
 * aplicativo ficam no ambiente; aqui só se informa se o escritório já
 * autorizou a conta. */
export async function GET() {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    const status = await getGoogleStatus(tenant.tenantId);
    return NextResponse.json(status);
  } catch (error) {
    return handleApiError(error);
  }
}
