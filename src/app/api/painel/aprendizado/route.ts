import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api";
import { requireTenant } from "@/lib/tenant/context";
import { getLearning, setEnabled } from "@/lib/aprendizado/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };

const preferenceSchema = z.object({ enabled: z.boolean() }).strict();

/**
 * GET — o aprendizado da PESSOA neste escritório (orientações ligadas?,
 * ciclo e o que já foi entendido). Pessoal: não exige permissão de recurso,
 * qualquer usuário do escritório vê o próprio. O escritório e a pessoa vêm
 * da sessão, nunca da requisição.
 */
export async function GET() {
  try {
    const { user, tenant } = await requireTenant();
    const learning = await getLearning(tenant.tenantId, user.id);
    return NextResponse.json(learning, { headers: NO_STORE });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PATCH { enabled } — ativar ou desativar as orientações automáticas. */
export async function PATCH(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenant();
    const parsed = preferenceSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    await setEnabled(tenant.tenantId, user.id, parsed.data.enabled);
    return NextResponse.json(await getLearning(tenant.tenantId, user.id), {
      headers: NO_STORE,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
