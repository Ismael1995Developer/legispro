import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import {
  countReminders,
  createReminder,
  getActiveReminders,
  getOverdueReminders,
  getRemindersNeedingPopup,
  getResolvedReminders,
  listReminders,
} from "@/lib/reminders/repository";
import {
  createReminderSchema,
  reminderFiltersSchema,
} from "@/lib/reminders/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `?mode=count` → badge do sino (overdue/upcoming/total do usuário logado).
 * `?mode=popup` → só os que precisam abrir o popup consolidado agora.
 * `?mode=overdue` → todos os vencidos (central/sino, sempre visível).
 * `?mode=mine` → todos os ativos do usuário logado (vencidos + próximos).
 * `?mode=resolved` → últimos concluídos do usuário logado.
 * Sem `mode` → lista filtrada (assignedUserId/status/targetType/targetId).
 */
export async function GET(req: NextRequest) {
  try {
    const user = await requireStaff();
    const url = new URL(req.url);
    const mode = url.searchParams.get("mode");

    if (mode === "count") {
      return NextResponse.json(await countReminders(user.id));
    }
    if (mode === "popup") {
      return NextResponse.json({
        reminders: await getRemindersNeedingPopup(user.id),
      });
    }
    if (mode === "overdue") {
      return NextResponse.json({
        reminders: await getOverdueReminders(user.id),
      });
    }
    if (mode === "mine") {
      return NextResponse.json({
        reminders: await getActiveReminders(user.id),
      });
    }
    if (mode === "resolved") {
      return NextResponse.json({
        reminders: await getResolvedReminders(user.id),
      });
    }

    const raw = Object.fromEntries(url.searchParams.entries());
    const parsed = reminderFiltersSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Filtros inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    return NextResponse.json({ reminders: await listReminders(parsed.data) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireStaff();
    const parsed = createReminderSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const reminder = await createReminder(parsed.data, user.id);
    return NextResponse.json({ reminder }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
