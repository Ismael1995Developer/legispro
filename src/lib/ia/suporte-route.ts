/**
 * Envio de chamado e de sugestão do escritório para a LeadForge (Feature-044):
 * só ADMIN, corpo validado aqui e de novo lá, ponte obrigatória. O chamado
 * vira ticket na fila da LeadForge; a sugestão aparece em Ideias. Quem abriu
 * vai junto (nome e e-mail do usuário do LegisPro), nunca vira usuário lá.
 */
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { requireTenant } from "@/lib/tenant/context";
import {
  SUPPORT_CATEGORIES,
  postIdea,
  postSupportRequest,
  readIaBridgeConfig,
  type IaBridgeResult,
} from "@/lib/ia/leadforge-client";

// Mesmas regras da LeadForge (saas-support/validation, saas-ideas).
const CONTROL_ANY = /[\u0000-\u001F]/;
const CONTROL_BODY = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/;
const line = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((v) => !CONTROL_ANY.test(v), { message: "texto inválido" });
const body = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((v) => !CONTROL_BODY.test(v), { message: "texto inválido" });

export const supportSchema = z
  .object({
    category: z.enum(SUPPORT_CATEGORIES),
    subject: line(3, 120),
    description: body(10, 2000),
    idempotencyKey: z
      .string()
      .trim()
      .min(8)
      .max(100)
      .regex(/^[A-Za-z0-9_-]+$/),
  })
  .strict();

export const ideaSchema = z
  .object({ title: line(3, 100), description: body(10, 1000) })
  .strict();

const UNAVAILABLE =
  "O suporte está indisponível agora. Tente de novo em instantes.";

function respond<T>(result: IaBridgeResult<T>): NextResponse {
  if (result.ok) return NextResponse.json({ ok: true, ...result.data });
  if (result.status >= 500 || result.code === "UNREACHABLE") {
    return NextResponse.json({ error: UNAVAILABLE }, { status: 503 });
  }
  return NextResponse.json(
    { error: result.error },
    { status: result.status === 429 ? 429 : 400 },
  );
}

async function context() {
  const user = await requireAdmin();
  const { tenant } = await requireTenant();
  const config = readIaBridgeConfig();
  return {
    tenantSlug: tenant.tenantSlug,
    requester: { name: user.name, email: user.email },
    config,
  };
}

export async function handleSupportPost(req: NextRequest) {
  try {
    const ctx = await context();
    const parsed = supportSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Confira o assunto (3+ letras) e a descrição (10+ letras)." },
        { status: 400 },
      );
    }
    if (!ctx.config) {
      return NextResponse.json({ error: UNAVAILABLE }, { status: 503 });
    }
    return respond(
      await postSupportRequest(ctx.config, ctx.tenantSlug, {
        ...parsed.data,
        requester: ctx.requester,
      }),
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function handleIdeaPost(req: NextRequest) {
  try {
    const ctx = await context();
    const parsed = ideaSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Confira o título (3+ letras) e a descrição (10+ letras)." },
        { status: 400 },
      );
    }
    if (!ctx.config) {
      return NextResponse.json({ error: UNAVAILABLE }, { status: 503 });
    }
    return respond(
      await postIdea(ctx.config, ctx.tenantSlug, {
        ...parsed.data,
        requester: ctx.requester,
      }),
    );
  } catch (error) {
    return handleApiError(error);
  }
}
