import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireAuth } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { OfficeSetupError } from "@/lib/config/office-setup";
import {
  completeOfficeSetup,
  readOfficeSetup,
} from "@/lib/config/office-setup-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/config/escritorio — o popup só aparece para o admin. */
export async function GET() {
  try {
    const user = await requireAuth();
    if (user.role !== "ADMIN") {
      return NextResponse.json({ pending: false, areas: [], payments: [] });
    }
    const tenant = await resolveTenantContext(user.id);
    const view = await readOfficeSetup(tenant.tenantId);
    return NextResponse.json(view);
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * POST — grava áreas e formas marcadas no popup de entrada. `requireAdmin`
 * inclui o portão de senha temporária e de maioridade pendente: a chamada
 * direta à API não grava nada antes de a pessoa sair dessas condições.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    const body = await req.json();
    await completeOfficeSetup(tenant.tenantId, body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof OfficeSetupError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
    return handleApiError(error);
  }
}
