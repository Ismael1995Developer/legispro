import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { resolveReminder, snoozeReminder } from "@/lib/reminders/repository";
import { snoozeReminderSchema } from "@/lib/reminders/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Corpo `{ action: "resolve" }` ou `{ action: "snooze", snoozedUntil }`. */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const user = await requireStaff();
    const id = parsePositiveId((await params).id, "Lembrete");
    const body = await req.json();

    if (body?.action === "resolve") {
      return NextResponse.json({
        reminder: await resolveReminder(id, user.id),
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
        reminder: await snoozeReminder(id, parsed.data, user.id),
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
