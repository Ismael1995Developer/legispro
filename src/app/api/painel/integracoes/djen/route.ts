import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import {
  DJEN_KEYS,
  getDjenOabs,
  normalizeDjenOab,
  type DjenOab,
} from "@/lib/djen/client";
import { setSetting, deleteSetting } from "@/lib/integracoes/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — OABs da busca DJEN (lista própria ou padrão do escritório) e o limite do plano. */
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
 * PATCH — grava a lista de OABs da busca DJEN (admin). Lista vazia volta à OAB
 * do escritório. Feature-042: acima do limite do plano (1 inclusa + extras,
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
    const { limit } = await getDjenOabs(tenant.tenantId);
    if (oabs.length > limit) {
      return NextResponse.json(
        {
          error: `Seu plano permite ${limit} OAB${limit > 1 ? "s" : ""} no DJEN. Contrate OAB adicional para cadastrar mais.`,
          code: "OAB_LIMIT",
          limit,
        },
        { status: 409 },
      );
    }
    if (oabs.length === 0) {
      // Vazio = volta a usar a OAB do escritório.
      await deleteSetting(DJEN_KEYS.lista, tenant.tenantId);
    } else {
      await setSetting(DJEN_KEYS.lista, JSON.stringify(oabs), tenant.tenantId);
    }
    // A OAB única antiga deixa de valer: a lista é a fonte (Feature-042).
    await deleteSetting(DJEN_KEYS.numero, tenant.tenantId);
    await deleteSetting(DJEN_KEYS.uf, tenant.tenantId);
    return NextResponse.json(await getDjenOabs(tenant.tenantId));
  } catch (error) {
    return handleApiError(error);
  }
}
