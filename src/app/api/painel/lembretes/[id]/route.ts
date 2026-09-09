import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantPermission } from "@/lib/tenant/context";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { resolveReminder, snoozeReminder } from "@/lib/reminders/repository";
import { snoozeReminderSchema } from "@/lib/reminders/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Corpo `{ action: "resolve" }` ou `{ action: "snooze", snoozedUntil }`. */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, scope, tenant } = await requireTenantPermission(
      "reminders",
      "EDIT",
    );
    const id = parsePositiveId((await params).id, "Lembrete");

    const existing = await prisma.entityReminder.findFirst({
      where: { id, tenantId: tenant.tenantId },
      select: { assignedUserId: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Lembrete não encontrado." },
        { status: 404 },
      );
    }
    const departmentPeerIds =
      scope === "DEPARTMENT" ? await getDepartmentPeerIds(user.id) : [];
    if (
      !isOwnerInScope(scope, existing.assignedUserId, {
        userId: user.id,
        departmentPeerIds,
      })
    ) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este lembrete." },
        { status: 403 },
      );
    }

    const body = await req.json();

    if (body?.action === "resolve") {
      return NextResponse.json({
        reminder: await resolveReminder(id, tenant.tenantId, user.id),
      });
    }
    if (body?.action === "snooze") {
      const parsed = snoozeReminderSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Dados inválidos", issues: parsed.error.issues },
          { status: 400 },
        );
      }
      return NextResponse.json({
        reminder: await snoozeReminder(
          id,
          tenant.tenantId,
          parsed.data,
          user.id,
        ),
      });
    }
    return NextResponse.json(
      { error: "Informe action: 'resolve' ou 'snooze'" },
      { status: 400 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
