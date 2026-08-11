import { NextRequest, NextResponse } from "next/server";
import { requireProfitabilityAccess } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { xlsxResponse } from "@/lib/dados/route-helpers";
import { parseRentabilidadeQuery } from "@/lib/rentabilidade/query-params";
import { getClientProfitability } from "@/lib/rentabilidade/repository";
import { buildClientProfitabilityWorkbook } from "@/lib/rentabilidade/export";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireProfitabilityAccess();
    const parsed = parseRentabilidadeQuery(new URL(req.url));
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const rows = await getClientProfitability(parsed.range, parsed.filters);
    const buffer = await buildClientProfitabilityWorkbook(rows);
    return xlsxResponse(buffer, "rentabilidade-clientes.xlsx");
  } catch (error) {
    return handleApiError(error);
  }
}
