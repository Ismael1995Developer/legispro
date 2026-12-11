import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, invalidInputResponse } from "@/lib/api";
import {
  getMetaSpendInFinance,
  setMetaSpendInFinance,
} from "@/lib/marketing/spend-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({ metaSpendInFinance: z.boolean() }).strict();

export async function GET() {
  try {
    const { tenant } = await requireTenantPermission("profitability", "VIEW");
    return NextResponse.json({
      metaSpendInFinance: await getMetaSpendInFinance(tenant.tenantId),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Muda a origem do gasto da Meta no resultado: descreve o que está
 * lançado no Financeiro, por isso exige finance:EDIT. */
export async function PUT(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "EDIT");
    const parsed = bodySchema.safeParse(
      await req.json().catch(() => undefined),
    );
    if (!parsed.success) return invalidInputResponse(parsed.error);
    const value = await setMetaSpendInFinance(
      tenant.tenantId,
      parsed.data.metaSpendInFinance,
      user.id,
    );
    return NextResponse.json({ metaSpendInFinance: value });
  } catch (error) {
    return handleApiError(error);
  }
}
