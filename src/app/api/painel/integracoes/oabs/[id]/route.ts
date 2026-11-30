/**
 * Bloco A2 — uma OAB monitorada do escritório.
 *
 * PATCH  /api/painel/integracoes/oabs/:id  { "djenEnabled": boolean }
 *        Liga/desliga a consulta ao DJEN, dentro do limite do plano (409
 *        `OAB_LIMIT` acima dele; o limite vem do servidor).
 * DELETE /api/painel/integracoes/oabs/:id
 *        Remove do LegisPro. Recusa (409 `SIJ_IN_USE`) se houver pedido ou
 *        monitoramento no SIJ: a saída da conta do fornecedor é da plataforma.
 *
 * Só o Admin humano; tudo filtrado pelo escritório da sessão.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import {
  handleApiError,
  invalidInputResponse,
  parsePositiveId,
} from "@/lib/api";
import { removeMonitoredOab, setDjenEnabled } from "@/lib/sij/monitored-oab";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

const patchSchema = z.object({ djenEnabled: z.boolean() }).strict();

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    const id = parsePositiveId((await context.params).id, "OAB");
    const body = await request.json().catch(() => null);
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return invalidInputResponse(parsed.error, "Dados inválidos.", {
        input: body,
      });
    }
    const oab = await setDjenEnabled({
      tenantId: tenant.tenantId,
      id,
      enabled: parsed.data.djenEnabled,
      actorId: user.id,
    });
    return NextResponse.json({ oab });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    const id = parsePositiveId((await context.params).id, "OAB");
    await removeMonitoredOab({
      tenantId: tenant.tenantId,
      id,
      actorId: user.id,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
