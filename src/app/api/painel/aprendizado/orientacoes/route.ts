import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api";
import { requireTenant } from "@/lib/tenant/context";
import { markUnderstood } from "@/lib/aprendizado/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const understoodSchema = z
  .object({
    key: z.string().min(3).max(80),
    version: z.number().int().min(1).max(1000),
  })
  .strict();

/**
 * POST { key, version } — "Entendi". Só aceita orientação do catálogo.
 * Idempotente: repetir não duplica nem muda nada.
 */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenant();
    const parsed = understoodSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    await markUnderstood(
      tenant.tenantId,
      user.id,
      parsed.data.key,
      parsed.data.version,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
