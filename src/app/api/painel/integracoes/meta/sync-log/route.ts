import { NextRequest, NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET — conta sincronizada (snapshot já persistido, sem chamar a Meta) +
 * histórico de sincronizações (Épico 42). Separado do health check, que faz
 * uma chamada AO VIVO — este endpoint é seguro para a tela de Rentabilidade
 * consultar sem custo de rede externa.
 */
export async function GET(req: NextRequest) {
  try {
    await requirePlatformAdmin();
    const limit = Math.min(
      Number(new URL(req.url).searchParams.get("limit")) || 10,
      50,
    );

    const [account, logs] = await Promise.all([
      prisma.marketingAdAccount.findFirst({
        where: { platform: "META" },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.marketingSyncLog.findMany({
        where: { provider: "META" },
        orderBy: { startedAt: "desc" },
        take: limit,
        include: { triggeredBy: { select: { name: true } } },
      }),
    ]);

    return NextResponse.json({
      account: account
        ? {
            externalAccountId: account.externalAccountId,
            name: account.name,
            currency: account.currency,
            timezone: account.timezone,
            status: account.status,
            lastSyncedAt: account.lastSyncedAt?.toISOString() ?? null,
            lastSyncError: account.lastSyncError,
          }
        : null,
      logs: logs.map((l) => ({
        id: l.id,
        status: l.status,
        startedAt: l.startedAt.toISOString(),
        finishedAt: l.finishedAt?.toISOString() ?? null,
        recordsRead: l.recordsRead,
        recordsCreated: l.recordsCreated,
        recordsUpdated: l.recordsUpdated,
        errorCode: l.errorCode,
        errorMessage: l.errorMessage,
        triggeredByName: l.triggeredBy?.name ?? null,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
