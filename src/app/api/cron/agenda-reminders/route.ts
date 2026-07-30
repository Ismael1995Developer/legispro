/**
 * Disparo de lembretes da Agenda — POST /api/cron/agenda-reminders
 *
 * Destinado a um agendador externo (cron), mesmo padrão de
 * /api/cron/crm-retention: protegido por segredo no header `x-cron-secret`
 * (== CRON_SECRET). Se CRON_SECRET não estiver configurado, a rota fica
 * desativada (503) — evita disparo de e-mail acidental/público.
 */

import { NextRequest, NextResponse } from "next/server";
import { sweepDueReminders } from "@/lib/agenda/reminder-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "REMINDERS_DISABLED" },
      { status: 503 },
    );
  }

  if (request.headers.get("x-cron-secret") !== secret) {
    return NextResponse.json(
      { ok: false, error: "UNAUTHORIZED" },
      { status: 401 },
    );
  }

  try {
    const result = await sweepDueReminders();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("[cron/agenda-reminders] erro:", error);
    return NextResponse.json({ ok: false, error: "INTERNAL" }, { status: 500 });
  }
}
