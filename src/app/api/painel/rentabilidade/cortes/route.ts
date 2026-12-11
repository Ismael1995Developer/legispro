import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { parseRentabilidadeQuery } from "@/lib/rentabilidade/query-params";
import { getProfitabilityBreakdown } from "@/lib/rentabilidade/repository";
import {
  BREAKDOWN_DIMENSIONS,
  type BreakdownDimension,
} from "@/lib/rentabilidade/allocation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET ?dimensao=cliente|processo|contrato|area|responsavel|tipo_servico
 * &rateio=1 — margem direta por corte e, opcionalmente, após rateio
 * proporcional à receita. */
export async function GET(req: NextRequest) {
  try {
    const { tenant } = await requireTenantPermission("profitability", "VIEW");
    const url = new URL(req.url);
    const parsed = parseRentabilidadeQuery(url);
    if (!parsed.ok)
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    const dimension = url.searchParams.get("dimensao") ?? "cliente";
    if (!(BREAKDOWN_DIMENSIONS as readonly string[]).includes(dimension))
      return NextResponse.json({ error: "Corte inválido" }, { status: 400 });
    const rateio = url.searchParams.get("rateio");
    if (rateio !== null && rateio !== "0" && rateio !== "1")
      return NextResponse.json({ error: "Rateio inválido" }, { status: 400 });
    const breakdown = await getProfitabilityBreakdown(
      parsed.range,
      parsed.filters,
      tenant.tenantId,
      dimension as BreakdownDimension,
      rateio === "1",
    );
    return NextResponse.json(breakdown);
  } catch (error) {
    return handleApiError(error);
  }
}
