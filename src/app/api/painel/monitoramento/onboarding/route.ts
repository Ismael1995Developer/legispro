/**
 * Onboarding do monitoramento (passo 3 da primeira entrada).
 *
 * GET  — o que o plano permite (SIJ incluso/adicional, vagas de OAB, meses e
 *        gratuidade do retroativo) e as preferências de notificação.
 * POST — grava nome profissional, OABs, retroativo e preferências; pede a
 *        ativação quando o plano permite. Sem OAB: só as preferências.
 *
 * Só o Admin humano; tudo no escritório da sessão. Nenhum preço aqui: a
 * oferta aponta para a contratação da LeadForge.
 */
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError, invalidInputResponse } from "@/lib/api";
import { getSijCommercialView } from "@/lib/sij/activation";
import {
  completeMonitoringOnboarding,
  readNotifyPrefs,
} from "@/lib/sij/onboarding";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    const [commercial, notify] = await Promise.all([
      getSijCommercialView(tenant.tenantId),
      readNotifyPrefs(tenant.tenantId),
    ]);
    return NextResponse.json({ commercial, notify });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  let body: unknown = null;
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    body = await request.json().catch(() => null);
    const result = await completeMonitoringOnboarding(
      tenant.tenantId,
      user.id,
      body,
    );
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      return invalidInputResponse(error, "Dados inválidos.", { input: body });
    }
    return handleApiError(error);
  }
}
