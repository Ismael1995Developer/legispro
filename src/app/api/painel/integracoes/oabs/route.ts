/**
 * Bloco A2 — OABs monitoradas do escritório (docs/monitoramento-juridico).
 *
 * GET  /api/painel/integracoes/oabs — lista com o status no DJEN e no SIJ,
 *      uso do limite do DJEN e se o plano permite pedir o SIJ.
 * POST /api/painel/integracoes/oabs — cadastra no LegisPro (só registro: não
 *      pede SIJ e não liga o DJEN).
 *
 * Só o Admin humano do escritório; tudo filtrado pelo escritório da sessão.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError, invalidInputResponse } from "@/lib/api";
import { addMonitoredOab, getTenantOabPanel } from "@/lib/sij/monitored-oab";
import {
  listTenantActivations,
  retryTenantTickets,
} from "@/lib/sij/activation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createSchema = z
  .object({
    uf: z.string().trim().length(2),
    number: z.string().trim().min(1).max(12),
    label: z.string().trim().max(120).nullish(),
    userId: z.number().int().positive().nullish(),
  })
  .strict();

export async function GET() {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    // Recuperação: chamado que ficou pendente (ponte fora do ar) é reenviado
    // quando o painel abre, além do cron.
    await retryTenantTickets(tenant.tenantId).catch(() => undefined);
    const [panel, activations] = await Promise.all([
      getTenantOabPanel(tenant.tenantId),
      listTenantActivations(tenant.tenantId),
    ]);
    return NextResponse.json({ ...panel, activations });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    const body = await request.json().catch(() => null);
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return invalidInputResponse(parsed.error, "OAB inválida.", {
        input: body,
      });
    }
    const oab = await addMonitoredOab({
      tenantId: tenant.tenantId,
      ...parsed.data,
      actorId: user.id,
    });
    return NextResponse.json({ oab }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
