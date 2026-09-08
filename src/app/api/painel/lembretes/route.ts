import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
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
import type { ReminderFilters } from "@/lib/reminders/types";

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
    const { user, scope } = await requirePermission("reminders", "VIEW");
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

    // Escopo (Rodada RBAC AÇÃO+ESCOPO): fora do modo "meu" (mode=count/
    // popup/overdue/mine/resolved, já auto-restritos ao usuário logado
    // acima), esta listagem geral aceitava `assignedUserId` livre do
    // cliente — quem tivesse `reminders:VIEW` conseguia ver a lista de
    // QUALQUER usuário, mesmo com escopo ASSIGNED/DEPARTMENT configurado no
    // cargo. Escopo não-ALL agora SUBSTITUI (nunca mescla) o filtro pedido.
    const filters: ReminderFilters = { ...parsed.data };
    if (scope === "ASSIGNED" || scope === "SELF") {
      filters.assignedUserId = user.id;
    } else if (scope === "DEPARTMENT") {
      filters.assignedUserId = await getDepartmentPeerIds(user.id);
    }

    return NextResponse.json({ reminders: await listReminders(filters) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await requirePermission("reminders", "CREATE");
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
