/**
 * A5.1A — casca das rotas de transferência em lote de clientes e processos.
 * Exige `<recurso>:EDIT`; o escopo é conferido registro a registro em
 * `transferResponsibility` (tudo ou nada). Modo suporte: somente leitura
 * (`requirePermission` já recusa escrita).
 */
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import {
  TRANSFER_BATCH_LIMIT,
  transferResponsibility,
} from "./responsabilidade";
import type { ResponsibilityResource } from "./departamentos";

const bodySchema = z
  .object({
    ids: z.array(z.number().int().positive()).min(1).max(TRANSFER_BATCH_LIMIT),
    departamentoId: z.number().int().positive().optional(),
    /** `null` tira o responsável. */
    responsavelId: z.number().int().positive().nullable().optional(),
  })
  .strict()
  .refine(
    (b) => b.departamentoId !== undefined || b.responsavelId !== undefined,
    { message: "Informe o departamento ou o responsável." },
  );

export async function transferRoute(
  req: NextRequest,
  resource: ResponsibilityResource,
): Promise<NextResponse> {
  try {
    const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
      resource,
      "EDIT",
    );
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 },
      );
    }
    const { ids, departamentoId, responsavelId } = parsed.data;
    const result = await transferResponsibility({
      resource,
      tenantId: tenant.tenantId,
      ids,
      ...(departamentoId !== undefined ? { departmentId: departamentoId } : {}),
      ...(responsavelId !== undefined
        ? { responsibleLawyerId: responsavelId }
        : {}),
      actor: { id: user.id, scope, scopeCtx },
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return handleApiError(error);
  }
}
