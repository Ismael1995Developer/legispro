import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import {
  runAttendanceWizard,
  AttendanceWizardError,
} from "@/lib/atendimentos/wizard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/painel/atendimentos/wizard — BUG-013.
 *
 * Substitui as 4 requisições sequenciais que o AtendimentoWizard.tsx fazia
 * (cliente → processo → financeiro → atendimento) por UMA chamada,
 * orquestrada atomicamente no servidor (ver src/lib/atendimentos/wizard.ts).
 */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission(
      "attendances",
      "CREATE",
    );
    const body = await req.json();

    // O wizard não é um atalho: exige a MESMA permissão que o endpoint
    // individual de cada módulo já exigia, conforme o que o payload pede
    // para criar.
    if (
      body &&
      typeof body === "object" &&
      (body as Record<string, unknown>).client &&
      typeof (body as Record<string, unknown>).client === "object" &&
      ((body as Record<string, unknown>).client as Record<string, unknown>)
        .mode === "new"
    ) {
      await requireTenantPermission("clients", "CREATE");
    }
    if (
      body &&
      typeof body === "object" &&
      (body as Record<string, unknown>).process
    ) {
      await requireTenantPermission("processes", "CREATE");
    }
    if (
      body &&
      typeof body === "object" &&
      (body as Record<string, unknown>).financialEntry
    ) {
      await requireTenantPermission("finance", "CREATE");
    }

    const result = await runAttendanceWizard(body, tenant.tenantId, user.id);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof AttendanceWizardError) {
      return NextResponse.json(
        { error: error.message, issues: error.issues },
        { status: error.status },
      );
    }
    return handleApiError(error);
  }
}
