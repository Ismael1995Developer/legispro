import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import {
  getDepartmentPeerIds,
  getSubordinateIds,
} from "@/lib/permissions/repository";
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
    const { user, scope, tenant } = await requireTenantPermission(
      "reminders",
      "VIEW",
    );
    const url = new URL(req.url);
    const mode = url.searchParams.get("mode");

    if (mode === "count") {
      return NextResponse.json(await countReminders(tenant.tenantId, user.id));
    }
    if (mode === "popup") {
      return NextResponse.json({
        reminders: await getRemindersNeedingPopup(tenant.tenantId, user.id),
      });
    }
    if (mode === "overdue") {
      return NextResponse.json({
        reminders: await getOverdueReminders(tenant.tenantId, user.id),
      });
    }
    if (mode === "mine") {
      return NextResponse.json({
        reminders: await getActiveReminders(tenant.tenantId, user.id),
      });
    }
    if (mode === "resolved") {
      return NextResponse.json({
        reminders: await getResolvedReminders(tenant.tenantId, user.id),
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
    // A5.1A: qualquer escopo que não seja ALL restringe (um valor novo nunca
    // cai em "sem filtro").
    if (scope === "DEPARTMENT") {
      filters.assignedUserId = await getDepartmentPeerIds(
        user.id,
        user.tenantId,
      );
    } else if (scope === "SUBORDINATES") {
      filters.assignedUserId = await getSubordinateIds(user.id, user.tenantId);
    } else if (scope !== "ALL") {
      filters.assignedUserId = user.id;
    }

    return NextResponse.json({
      reminders: await listReminders(tenant.tenantId, filters),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission(
      "reminders",
      "CREATE",
    );
    const parsed = createReminderSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const reminder = await createReminder(
      parsed.data,
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ reminder }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
