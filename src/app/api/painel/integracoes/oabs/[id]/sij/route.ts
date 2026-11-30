/**
 * POST /api/painel/integracoes/oabs/:id/sij  { "retro"?: boolean }
 *
 * O escritório pede a ativação do monitoramento SIJ desta OAB. Cria o pedido
 * persistente e abre o chamado na LeadForge (prazo de até 24 h). Sem o SIJ no
 * plano: 403 com a oferta do módulo. Sem vaga de OAB: 409 com a oferta de OAB
 * adicional. Repetir devolve o mesmo pedido. Nada aqui marca a OAB como
 * monitorada: isso só vem da confirmação administrativa.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { requestSijActivation } from "@/lib/sij/activation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({ retro: z.boolean().optional() }).strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    const id = parsePositiveId((await context.params).id, "OAB");
    const raw = await request.text();
    const parsed = bodySchema.safeParse(raw ? JSON.parse(raw) : {});
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    const activation = await requestSijActivation({
      tenantId: tenant.tenantId,
      monitoredOabId: id,
      actorId: user.id,
      retro: parsed.data.retro,
    });
    return NextResponse.json({ activation });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    return handleApiError(error);
  }
}
