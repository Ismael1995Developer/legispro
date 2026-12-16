import { NextRequest, NextResponse } from "next/server";
import { getSupportContext } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { isPlatformAdmin, requireTenant } from "@/lib/tenant/context";
import {
  firstValueEventSchema,
  recordFirstValue,
} from "@/lib/publicacoes/first-value";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Feature-074.10: marca a primeira análise ou tarefa confirmada do
 * escritório (exemplo separado do uso real). Só etapa e origem: nenhum
 * texto, CNJ, OAB ou pessoa. Acesso interno (suporte, plataforma) não conta.
 */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenant();
    const parsed = firstValueEventSchema.safeParse(
      await req.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    const internal =
      !user.membershipId ||
      isPlatformAdmin(user.id) ||
      (await getSupportContext()) !== null;
    if (!internal) {
      await recordFirstValue(prisma, tenant.tenantId, parsed.data);
    }
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return handleApiError(error);
  }
}
