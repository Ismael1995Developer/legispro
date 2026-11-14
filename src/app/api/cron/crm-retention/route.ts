/**
 * Expurgo de retenção do CRM — POST /api/cron/crm-retention
 *
 * Destinado a um agendador externo (cron). Protegido por segredo no header
 * `x-cron-secret` (== CRON_SECRET). Se CRON_SECRET não estiver configurado,
 * a rota fica desativada (503) para evitar expurgo acidental/público.
 */

import { NextRequest, NextResponse } from "next/server";
import { safeEqualSecret } from "@/lib/security/secret-compare";
import {
  purgeOldLeadsAllTenants,
  DEFAULT_RETENTION_DAYS,
} from "@/lib/crm/retention";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "RETENTION_DISABLED" },
      { status: 503 },
    );
  }

  if (!safeEqualSecret(request.headers.get("x-cron-secret"), secret)) {
    return NextResponse.json(
      { ok: false, error: "UNAUTHORIZED" },
      { status: 401 },
    );
  }

  try {
    const days =
      Number(process.env.CRM_RETENTION_DAYS?.trim()) || DEFAULT_RETENTION_DAYS;
    const result = await purgeOldLeadsAllTenants(days);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("[cron/crm-retention] erro:", error);
    return NextResponse.json({ ok: false, error: "INTERNAL" }, { status: 500 });
  }
}
