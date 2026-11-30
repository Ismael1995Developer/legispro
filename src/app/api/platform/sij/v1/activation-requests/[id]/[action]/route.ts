/**
 * POST /api/platform/sij/v1/activation-requests/:id/:action
 * action = confirm | register | retro | suspend | cancel | failure
 *
 * Autenticação `x-platform-secret`; cabeçalho `Idempotency-Key` obrigatório
 * (mesma chave = mesma resposta, sem novo efeito). Contrato em
 * docs/monitoramento-juridico/LEADFORGE-CONTRACT.md.
 *
 * `confirm` é a ÚNICA forma de a OAB virar ACTIVE por este fluxo, e só deve
 * ser chamada depois do cadastro efetivo no fornecedor.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { platformGuard } from "@/lib/sij/platform-auth";
import {
  ActivationError,
  closeActivation,
  confirmActivation,
  confirmRetro,
  registerActivation,
  withPlatformCommand,
} from "@/lib/sij/activation";
import { MonitoredOabError } from "@/lib/sij/monitored-oab";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const actor = z.string().trim().min(1).max(120);
const schemas = {
  confirm: z
    .object({
      actor,
      confirmVendorActive: z.literal(true),
      accountKey: z
        .string()
        .regex(/^[a-z0-9:_-]{1,64}$/i)
        .optional(),
      allowShared: z.boolean().optional(),
    })
    .strict(),
  register: z
    .object({
      actor,
      accountKey: z
        .string()
        .regex(/^[a-z0-9:_-]{1,64}$/i)
        .optional(),
    })
    .strict(),
  retro: z
    .object({
      actor,
      paymentConfirmed: z.literal(true),
      paymentRef: z.string().trim().max(120).optional(),
      months: z.number().int().min(1).max(12).optional(),
    })
    .strict(),
  suspend: z.object({ actor, reason: z.string().max(200).optional() }).strict(),
  cancel: z.object({ actor, reason: z.string().max(200).optional() }).strict(),
  failure: z
    .object({
      actor,
      code: z.string().regex(/^[A-Z0-9_]{2,60}$/),
    })
    .strict(),
} as const;
type Action = keyof typeof schemas;

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; action: string }> },
) {
  const denied = platformGuard(request);
  if (denied) return denied;
  const { id: rawId, action } = await context.params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0 || !(action in schemas)) {
    return NextResponse.json(
      { ok: false, error: "NOT_FOUND" },
      { status: 404 },
    );
  }
  const key = request.headers.get("idempotency-key")?.trim() ?? "";
  if (!/^[A-Za-z0-9:_.-]{8,120}$/.test(key)) {
    return NextResponse.json(
      { ok: false, error: "IDEMPOTENCY_KEY_REQUIRED" },
      { status: 400 },
    );
  }
  const parsed = schemas[action as Action].safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "INVALID_BODY" },
      { status: 400 },
    );
  }

  try {
    const result = await withPlatformCommand(
      key,
      `sij.activation.${action}:${id}`,
      async () => {
        const body = parsed.data as Record<string, unknown> & { actor: string };
        if (action === "confirm") {
          const out = await confirmActivation(id, {
            actor: body.actor,
            accountKey: body.accountKey as string | undefined,
            allowShared: body.allowShared as boolean | undefined,
          });
          let delivered: number | null = null;
          if (out.activatedNow) {
            const { redistributeSijForTenant } = await import(
              "@/lib/sij/central-sync"
            );
            const redistribution = await redistributeSijForTenant({
              tenantId: out.tenantId,
              accountKey: body.accountKey as string | undefined,
            });
            delivered = redistribution.metrics.itemsDelivered;
          }
          return {
            status: 200,
            body: { ok: true, version: 1, status: out.status, delivered },
          };
        }
        if (action === "register") {
          const out = await registerActivation(id, {
            actor: body.actor,
            accountKey: body.accountKey as string | undefined,
          });
          return { status: 200, body: { ok: true, version: 1, ...out } };
        }
        if (action === "retro") {
          const out = await confirmRetro(id, {
            actor: body.actor,
            paymentRef: body.paymentRef as string | undefined,
            months: body.months as number | undefined,
          });
          return { status: 200, body: { ok: true, version: 1, ...out } };
        }
        const out = await closeActivation(id, {
          action: action as "suspend" | "cancel" | "failure",
          actor: body.actor,
          code: body.code as string | undefined,
        });
        return { status: 200, body: { ok: true, version: 1, ...out } };
      },
    );
    return NextResponse.json(result.body, {
      status: result.status,
      headers: result.replay ? { "idempotent-replay": "true" } : undefined,
    });
  } catch (error) {
    if (
      error instanceof ActivationError ||
      error instanceof MonitoredOabError
    ) {
      return NextResponse.json(
        { ok: false, error: error.code, message: error.message },
        { status: error.status },
      );
    }
    console.error("[platform/sij/v1] erro:", error);
    return NextResponse.json({ ok: false, error: "INTERNAL" }, { status: 500 });
  }
}
