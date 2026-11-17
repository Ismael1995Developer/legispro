import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/api";
import { requireTenant } from "@/lib/tenant/context";
import { getCommunications } from "@/lib/comunicacao/leadforge";
import {
  applyReceipts,
  loadReceipts,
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
    return NextResponse.json(applyReceipts(data, receipts), {
      headers: NO_STORE,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

const bodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("dismiss"),
    id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  }),
  z.object({ action: z.literal("read_news") }),
]);

/**
 * POST `{ action: "dismiss", id }` fecha um anúncio só para quem clicou;
 * `{ action: "read_news" }` marca como lidas as novidades que ele vê agora.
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
