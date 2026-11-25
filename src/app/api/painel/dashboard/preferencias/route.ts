import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { handleApiError } from "@/lib/api";
import { requireTenantPermission } from "@/lib/tenant/context";
import {
  applyDashboardPreferencesPatch,
  parseDashboardPreferences,
} from "@/lib/dashboard/preferences";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function readPreferences(userId: number) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { dashboardPreferences: true },
  });
  return parseDashboardPreferences(user?.dashboardPreferences ?? null);
}

/** GET — módulos e modo inicial deste usuário. */
export async function GET() {
  try {
    const { user } = await requireTenantPermission("dashboard", "VIEW");
    const preferences = await readPreferences(user.id);
    return NextResponse.json(
      { preferences },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

/** PATCH — grava a preferência só deste usuário. */
export async function PATCH(request: Request) {
  try {
    const { user } = await requireTenantPermission("dashboard", "VIEW");
    const current = await readPreferences(user.id);
    const body = await request.json().catch(() => null);
    const next = applyDashboardPreferencesPatch(current, body);
    if (!next) {
      return NextResponse.json(
        { error: "Preferência inválida." },
        { status: 400 },
      );
    }
    await prisma.user.update({
      where: { id: user.id },
      data: {
        dashboardPreferences: next as unknown as Prisma.InputJsonValue,
      },
    });
    return NextResponse.json({ preferences: next });
  } catch (error) {
    return handleApiError(error);
  }
}
