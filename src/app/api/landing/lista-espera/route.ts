/**
 * Cadastro da lista de espera na landing. Valida aqui (anti-bot, limite e
 * formato) e grava na LeadForge. A resposta de sucesso não diz se o e-mail
 * já estava na lista.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getClientIp, isRateLimited } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import {
  fetchPublicWaitlist,
  submitWaitlistSignup,
} from "@/lib/landing/waitlist";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

const bodySchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(200),
  instagram: z
    .string()
    .trim()
    .max(40)
    .transform((value) => `@${value.replace(/^@+/, "")}`)
    .refine((value) => /^@[A-Za-z0-9._]{2,30}$/.test(value)),
  consent: z.literal(true),
  consentVersion: z.number().int().min(1),
  turnstileToken: z.string().max(4096).optional(),
  website: z.string().max(200).optional(),
});

/** Texto público do aceite. Sem dados de quem se inscreveu. */
export async function GET() {
  const list = await fetchPublicWaitlist();
  return NextResponse.json({ list }, { headers: NO_STORE });
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  if (isRateLimited(`waitlist:${ip}`, 10 * 60_000, 5)) {
    return NextResponse.json(
      { error: "Muitas tentativas. Tente novamente em alguns minutos." },
      { status: 429, headers: NO_STORE },
    );
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Confira nome, e-mail, Instagram e o aceite." },
      { status: 400, headers: NO_STORE },
    );
  }
  if (parsed.data.website) {
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  }

  const turnstile = await verifyTurnstile(parsed.data.turnstileToken, ip);
  if (!turnstile.success) {
    return NextResponse.json(
      {
        error:
          "Verificação anti-bot falhou. Recarregue a página e tente de novo.",
      },
      { status: 400, headers: NO_STORE },
    );
  }

  const list = await fetchPublicWaitlist();
  if (!list?.open || list.consentVersion !== parsed.data.consentVersion) {
    return NextResponse.json(
      {
        error: list
          ? "O texto do aceite mudou. Recarregue a página e confirme."
          : "Esta lista não está recebendo inscrições agora. Tente de novo mais tarde.",
      },
      { status: 409, headers: NO_STORE },
    );
  }

  const result = await submitWaitlistSignup({
    name: parsed.data.name,
    email: parsed.data.email,
    instagram: parsed.data.instagram,
    consentVersion: parsed.data.consentVersion,
  });
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status, headers: NO_STORE },
    );
  }
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
