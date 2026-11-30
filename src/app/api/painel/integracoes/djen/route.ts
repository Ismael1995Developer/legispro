import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { getDjenOabs, normalizeDjenOab, type DjenOab } from "@/lib/djen/client";
import { replaceDjenSelection } from "@/lib/sij/monitored-oab";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — OABs da busca DJEN (OAB unificada com DJEN ligado) e o limite do plano. */
export async function GET() {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    return NextResponse.json(await getDjenOabs(tenant.tenantId));
  } catch (error) {
    return handleApiError(error);
  }
}

const schema = z
  .object({
    oabs: z
      .array(
        z
          .object({
            numero: z.string().trim().max(20),
            uf: z.string().trim().length(2),
          })
          .strict(),
      )
      .max(20),
  })
  .strict();

/**
 * PATCH — grava a lista de OABs da busca DJEN (admin). Lista vazia desliga o
 * DJEN (MJ-004: sem OAB padrão do ambiente). Feature-042: acima do limite do plano (1 inclusa + extras,
 * teto 5) responde 409 e nada é gravado; o limite vem do servidor, nunca do
 * corpo.
 */
export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    const oabs: DjenOab[] = [];
    const seen = new Set<string>();
    for (const item of parsed.data.oabs) {
      const oab = normalizeDjenOab(item);
      if (!oab) {
        return NextResponse.json(
          { error: `OAB inválida: ${item.numero}/${item.uf}.` },
          { status: 400 },
        );
      }
      const key = `${oab.uf}:${oab.numero}`;
      if (!seen.has(key)) {
        seen.add(key);
        oabs.push(oab);
      }
    }
    // Bloco A2: a seleção vai para a OAB unificada (`MonitoredOab`), com o
    // limite conferido na trava e espelho em `Setting.djen_oabs`. Lista vazia
    // desliga o DJEN: não há mais OAB padrão do ambiente (MJ-004).
    await replaceDjenSelection({
      tenantId: tenant.tenantId,
      oabs,
      actorId: user.id,
    });
    return NextResponse.json(await getDjenOabs(tenant.tenantId));
  } catch (error) {
    return handleApiError(error);
  }
}
