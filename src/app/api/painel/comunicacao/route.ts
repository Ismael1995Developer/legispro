import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/api";
import { requireTenant } from "@/lib/tenant/context";
import { getCommunications } from "@/lib/comunicacao/leadforge";
import {
  applyReceipts,
  loadMaintenanceReceipts,
  loadReceipts,
  recordMaintenanceReceipt,
  recordReceipts,
} from "@/lib/comunicacao/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * GET — anúncios (faixa, cartão, popup) e novidades que a LeadForge publicou
 * para o escritório da sessão (Bug-033), sem o que este usuário já fechou, e
 * as novidades com a marca de lida. Qualquer usuário do escritório vê.
 */
export async function GET() {
  try {
    const { user, tenant } = await requireTenant();
    const data = await getCommunications(tenant.tenantSlug);
    const receipts = await loadReceipts(prisma, {
      tenantId: tenant.tenantId,
      userId: user.id,
      ids: [
        ...data.announcements.map((item) => item.id),
        ...data.news.map((item) => item.id),
      ],
    });
    // Feature-064: a ciência de manutenção é da pessoa (vale em todos os
    // escritórios dela), por isso a leitura própria.
    const maintenance = await loadMaintenanceReceipts(prisma, {
      userId: user.id,
      ids: data.maintenance.map((item) => item.id),
    });
    return NextResponse.json(
      applyReceipts(data, new Map([...receipts, ...maintenance])),
      { headers: NO_STORE },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

const announcementId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("dismiss"), id: announcementId }),
  z.object({ action: z.literal("read_news") }),
  z.object({ action: z.literal("maintenance_seen"), id: announcementId }),
  z.object({ action: z.literal("maintenance_ack"), id: announcementId }),
]);

/**
 * POST `{ action: "dismiss", id }` fecha um anúncio só para quem clicou;
 * `{ action: "read_news" }` marca como lidas as novidades que ele vê agora.
 * Feature-064: `maintenance_seen` (pop-up exibido) e `maintenance_ack`
 * ("Entendi", X ou Esc) para um aviso de manutenção.
 * Só vale para o que a LeadForge publicou para este escritório.
 */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenant();
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Pedido inválido." },
        { status: 400, headers: NO_STORE },
      );
    }
    const data = await getCommunications(tenant.tenantSlug);
    const body = parsed.data;
    if (
      body.action === "maintenance_seen" ||
      body.action === "maintenance_ack"
    ) {
      const saved = await recordMaintenanceReceipt(prisma, {
        tenantId: tenant.tenantId,
        userId: user.id,
        id: body.id,
        allowed: new Set(data.maintenance.map((item) => item.id)),
        kind: body.action === "maintenance_ack" ? "acknowledged" : "seen",
      });
      return NextResponse.json({ saved: saved ? 1 : 0 }, { headers: NO_STORE });
    }
    const ids =
      body.action === "dismiss" ? [body.id] : data.news.map((item) => item.id);
    const allowed = new Set(
      body.action === "dismiss"
        ? data.announcements.map((item) => item.id)
        : data.news.map((item) => item.id),
    );
    const saved = await recordReceipts(prisma, {
      tenantId: tenant.tenantId,
      userId: user.id,
      ids,
      allowed,
      kind: body.action === "dismiss" ? "dismissed" : "read",
    });
    return NextResponse.json({ saved }, { headers: NO_STORE });
  } catch (error) {
    return handleApiError(error);
  }
}
