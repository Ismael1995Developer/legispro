/**
 * A5.1B — PUT /api/painel/integracoes/oabs/:id/distribuicao
 * { departmentId: number | null, defaultResponsibleId: number | null,
 *   usePrimaryFallback: boolean }
 *
 * Destino das comunicações desta OAB. Vale só para o que chegar depois:
 * nada que já foi recebido muda de departamento. Só o Admin humano (como as
 * demais rotas de OAB); departamento e responsável validados no servidor.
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
import { setOabDistribution } from "@/lib/organizacao/distribuicao";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

const schema = z
  .object({
    departmentId: z.number().int().positive().nullable(),
    defaultResponsibleId: z.number().int().positive().nullable(),
    usePrimaryFallback: z.boolean(),
  })
  .strict();

export async function PUT(request: Request, context: Context) {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    const id = parsePositiveId((await context.params).id, "OAB");
    const body = await request.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return invalidInputResponse(parsed.error, "Dados inválidos.", {
        input: body,
      });
    }
    await setOabDistribution(tenant.tenantId, id, parsed.data, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
