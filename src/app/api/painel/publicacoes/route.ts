import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { fetchPublicacoes } from "@/lib/djen/client";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/publicacoes — intimações/publicações do DJEN (pela OAB). */
export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const tenant = await resolveTenantContext(user.id);
    const limit = Math.min(
      50,
      Math.max(5, Number(new URL(req.url).searchParams.get("limit")) || 15),
    );
    const publicacoes = await fetchPublicacoes(tenant.tenantId, limit);
    const numbers = publicacoes
      .map((item) => item.processo.replace(/\D/g, ""))
      .filter(Boolean);
    // Fase 1.2E (MT-4) — nunca relacionar um número de publicação a um
    // Processo de OUTRO tenant: mesmo CNJ (improvável, mas não impossível
    // entre escritórios diferentes) nunca deve vazar `processId` alheio.
    const processes = numbers.length
      ? await prisma.process.findMany({
          where: {
            processNumber: { in: numbers },
            tenantId: tenant.tenantId,
          },
          select: { id: true, processNumber: true },
        })
      : [];
    const ids = new Map(
      processes.map((process) => [process.processNumber, process.id]),
    );
    for (const item of publicacoes) {
      item.processId = ids.get(item.processo.replace(/\D/g, "")) ?? null;
    }
    return NextResponse.json({ publicacoes });
  } catch (error) {
    return handleApiError(error);
  }
}
