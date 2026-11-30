/**
 * Bloco A2 — ponte LeadForge → LegisPro: decisão da plataforma sobre uma OAB.
 *
 * POST /api/platform/sij/oabs/:id — `x-platform-secret`. Corpo:
 *   { "action": "register", "actor": "...", "accountKey"?: "platform" }
 *   { "action": "activate", "actor": "...", "confirmVendorActive": true,
 *     "allowShared"?: true }
 *   { "action": "suspend", "actor": "..." }
 *
 * ACTIVE só com `confirmVendorActive: true` (a plataforma afirma que o
 * fornecedor ativou). Mesma OAB ativa em outro escritório exige `allowShared`.
 * Ao ativar, o que já está na área de preparação é entregue ao escritório SEM
 * nova chamada ao fornecedor.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { platformGuard } from "@/lib/sij/platform-auth";
import {
  applyPlatformOabAction,
  MonitoredOabError,
} from "@/lib/sij/monitored-oab";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const actor = z.string().trim().min(1).max(120);
const accountKey = z
  .string()
  .regex(/^[a-z0-9:_-]{1,64}$/i)
  .optional();
const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("register"), actor, accountKey }).strict(),
  z
    .object({
      action: z.literal("activate"),
      actor,
      accountKey,
      confirmVendorActive: z.boolean(),
      allowShared: z.boolean().optional(),
    })
    .strict(),
  z.object({ action: z.literal("suspend"), actor }).strict(),
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const denied = platformGuard(request);
  if (denied) return denied;
  const id = Number((await context.params).id);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json(
      { ok: false, error: "INVALID_ID" },
      { status: 400 },
    );
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "INVALID_BODY" },
      { status: 400 },
    );
  }
  try {
    const outcome = await applyPlatformOabAction(id, parsed.data);
    let redistribution: { status: string; delivered: number } | null = null;
    if (outcome.activated) {
      const { redistributeSijForTenant } = await import(
        "@/lib/sij/central-sync"
      );
      const result = await redistributeSijForTenant({
        tenantId: outcome.tenantId,
        trigger: "MANUAL",
        accountKey:
          parsed.data.action === "activate"
            ? parsed.data.accountKey
            : undefined,
      });
      redistribution = {
        status: result.status,
        delivered: result.metrics.itemsDelivered,
      };
    }
    return NextResponse.json({
      ok: true,
      status: outcome.status,
      redistribution,
    });
  } catch (error) {
    if (error instanceof MonitoredOabError) {
      return NextResponse.json(
        { ok: false, error: error.code, message: error.message },
        { status: error.status },
      );
    }
    console.error("[platform/sij/oabs] erro:", error);
    return NextResponse.json({ ok: false, error: "INTERNAL" }, { status: 500 });
  }
}
