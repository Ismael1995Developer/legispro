/**
 * Disparo de lembretes da Agenda — POST /api/cron/agenda-reminders
 *
 * Destinado a um agendador externo (cron), mesmo padrão de
 * /api/cron/crm-retention: protegido por segredo no header `x-cron-secret`
 * (== CRON_SECRET). Se CRON_SECRET não estiver configurado, a rota fica
 * desativada (503) — evita disparo de e-mail acidental/público.
 *
 * Fase 1.2D (MT-3) — cron não tem sessão de usuário, então não há tenant
 * ativo para resolver: lista os tenants ACTIVE e varre lembretes tenant por
 * tenant (`sweepDueReminders(tenantId)`), nunca uma varredura global.
 */

import { NextRequest, NextResponse } from "next/server";
import { safeEqualSecret } from "@/lib/security/secret-compare";
import { prisma } from "@/lib/prisma";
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

  if (!safeEqualSecret(request.headers.get("x-cron-secret"), secret)) {
    return NextResponse.json(
      { ok: false, error: "UNAUTHORIZED" },
      { status: 401 },
    );
  }

  try {
    const tenants = await prisma.tenant.findMany({
      where: { status: "ACTIVE" },
      select: { id: true },
    });

    let sent = 0;
    let failed = 0;
    let skipped = 0;
    let tenantsFailed = 0;
    for (const { id: tenantId } of tenants) {
      // Feature-031.5: um escritório com erro não interrompe os seguintes
      // (antes, um erro de banco no 3º deixava todos os demais sem lembrete).
      try {
        const result = await sweepDueReminders(tenantId);
        sent += result.sent;
        failed += result.failed;
        skipped += result.skipped;
      } catch (error) {
        tenantsFailed++;
        console.error(
          `[cron/agenda-reminders] escritório ${tenantId} falhou:`,
          error,
        );
      }
    }

    // 500 quando algum escritório falhou, para o agendador detectar.
    const ok = tenantsFailed === 0;
    return NextResponse.json(
      {
        ok,
        tenants: tenants.length,
        tenantsFailed,
        sent,
        failed,
        skipped,
      },
      { status: ok ? 200 : 500 },
    );
  } catch (error) {
    console.error("[cron/agenda-reminders] erro:", error);
    return NextResponse.json({ ok: false, error: "INTERNAL" }, { status: 500 });
  }
}
