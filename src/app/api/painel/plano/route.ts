import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { requireTenant } from "@/lib/tenant/context";
import { fetchPlanoView, readIaBridgeConfig } from "@/lib/ia/leadforge-client";
import { leadforgePlanoUrl } from "@/lib/ia/plano-route";
import {
  bridgeSaysExempt,
  entitlementsAreExempt,
  payloadIsExempt,
} from "@/lib/ia/billing-exempt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMPTY = {
  subscription: null,
  addons: [],
  invoices: [],
  nextCharge: null,
};

/** GET — plano e faturas. Conta isenta responde com `exempt`, sem parecer falha. */
export async function GET() {
  try {
    await requireAdmin();
    const { tenant } = await requireTenant();
    const planoUrl = leadforgePlanoUrl();
    const stored = await prisma.tenant.findUnique({
      where: { id: tenant.tenantId },
      select: { entitlements: true },
    });
    if (entitlementsAreExempt(stored?.entitlements)) {
      return NextResponse.json({
        available: true,
        exempt: true,
        planoUrl,
        ...EMPTY,
      });
    }

    const config = readIaBridgeConfig();
    if (!config) {
      return NextResponse.json({ available: false, planoUrl });
    }
    const result = await fetchPlanoView(config, tenant.tenantSlug);
    if (!result.ok) {
      if (bridgeSaysExempt(result)) {
        return NextResponse.json({
          available: true,
          exempt: true,
          planoUrl,
          ...EMPTY,
        });
      }
      return NextResponse.json({ available: false, planoUrl });
    }
    if (payloadIsExempt(result.data)) {
      return NextResponse.json({
        available: true,
        exempt: true,
        planoUrl,
        ...result.data,
      });
    }
    return NextResponse.json({
      available: true,
      planoUrl,
      ...result.data,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
