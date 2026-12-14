/**
 * Ponte LeadForge → Legispro (Feature-052.1): fatos de USO de um escritório,
 * para o onboarding e o risco de cancelamento da LeadForge.
 *
 * GET /api/platform/tenants/:slug/facts
 *
 * Autenticação de máquina (`x-platform-secret`). Só LEITURA e só NÚMEROS e
 * datas: nenhum nome, documento ou conteúdo de cliente sai daqui.
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  isValidPlatformSecret,
  platformSecretConfigured,
} from "@/lib/modules/platform-secret";
import { HUMAN_ONLY } from "@/lib/permissions/agent-policy";
import { getDjenOabs } from "@/lib/djen/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}$/;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const secret = platformSecretConfigured();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "PLATFORM_BRIDGE_DISABLED" },
      { status: 503 },
    );
  }
  if (
    !isValidPlatformSecret(request.headers.get("x-platform-secret"), secret)
  ) {
    return NextResponse.json(
      { ok: false, error: "UNAUTHORIZED" },
      { status: 401 },
    );
  }

  const { slug } = await context.params;
  if (!SLUG_PATTERN.test(slug)) {
    return NextResponse.json(
      { ok: false, error: "INVALID_SLUG" },
      { status: 400 },
    );
  }

  try {
    const tenant = await prisma.tenant.findUnique({
      where: { slug },
      select: { id: true, contact: true, createdAt: true },
    });
    if (!tenant) {
      return NextResponse.json(
        { ok: false, error: "NOT_FOUND" },
        { status: 404 },
      );
    }
    const tenantId = tenant.id;
    const [
      members,
      lastLogin,
      clients,
      processes,
      imports,
      djen,
      sijOabsActive,
      sijOabsPending,
    ] = await Promise.all([
      // Agente de IA não é pessoa: não conta como membro em uso.
      prisma.tenantMembership.count({
        where: { tenantId, active: true, user: HUMAN_ONLY },
      }),
      prisma.user.aggregate({
        _max: { lastLoginAt: true },
        where: {
          ...HUMAN_ONLY,
          tenantMemberships: { some: { tenantId, active: true } },
        },
      }),
      prisma.client.count({ where: { tenantId } }),
      prisma.process.count({ where: { tenantId } }),
      prisma.dataImportBatch.count({
        where: {
          tenantId,
          status: { in: ["COMPLETED", "COMPLETED_WITH_ERRORS"] },
        },
      }),
      getDjenOabs(tenantId),
      // Feature-063 (LeadForge): custo do fornecedor por OAB ativa e fila.
      prisma.monitoredOab.count({ where: { tenantId, sijStatus: "ACTIVE" } }),
      prisma.monitoredOab.count({
        where: { tenantId, sijStatus: { in: ["REQUESTED", "REGISTERED"] } },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      slug,
      facts: {
        members,
        lastLoginAt: lastLogin._max.lastLoginAt?.toISOString() ?? null,
        clients,
        processes,
        importsCompleted: imports,
        oabConfigured: djen.oabs.length > 0,
        sijOabsActive,
        sijOabsPending,
        officeContactFilled: tenant.contact != null,
        ageDays: Math.floor(
          (Date.now() - tenant.createdAt.getTime()) / 86_400_000,
        ),
      },
    });
  } catch (error) {
    console.error("[platform/facts] erro:", error);
    return NextResponse.json({ ok: false, error: "INTERNAL" }, { status: 500 });
  }
}
