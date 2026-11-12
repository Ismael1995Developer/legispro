/**
 * POST /api/auth/password-reset/request  { "email": "..." }
 *
 * Envia o código de recuperação por e-mail. Resposta SEMPRE igual (200), exista
 * ou não a conta — nunca revela quem tem cadastro. Limite por IP e por e-mail.
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getClientIp, isRateLimited } from "@/lib/rate-limit";
import {
  RESET_CODE_TTL_MS,
  requestPasswordReset,
} from "@/lib/auth/password-reset";
import { sendTemplatedEmail } from "@/lib/email/send-template";
import { PasswordResetCodeEmail } from "@/lib/email/templates/password-reset-code";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_IP = 10;
const MAX_PER_EMAIL = 3;

const GENERIC = {
  ok: true,
  message: "Se o e-mail estiver cadastrado, enviamos um código de 6 dígitos.",
};

export async function POST(req: NextRequest) {
  let email = "";
  try {
    const body = (await req.json()) as { email?: unknown };
    email = typeof body.email === "string" ? body.email.trim() : "";
  } catch {
    return NextResponse.json({ error: "Informe o e-mail." }, { status: 400 });
  }
  if (!email || email.length > 200) {
    return NextResponse.json({ error: "Informe o e-mail." }, { status: 400 });
  }

  const normalized = email.toLowerCase();
  if (
    isRateLimited(`reset:ip:${getClientIp(req)}`, WINDOW_MS, MAX_PER_IP) ||
    isRateLimited(`reset:email:${normalized}`, WINDOW_MS, MAX_PER_EMAIL)
  ) {
    return NextResponse.json(
      { error: "Muitas tentativas. Tente novamente mais tarde." },
      { status: 429 },
    );
  }

  try {
    const result = await requestPasswordReset(prisma, normalized);
    if (result.delivered) {
      await sendTemplatedEmail({
        to: result.email,
        subject: "Seu código para redefinir a senha do Legispro",
        template: PasswordResetCodeEmail({
          recipientName: result.name,
          code: result.code,
          validMinutes: Math.round(RESET_CODE_TTL_MS / 60_000),
        }),
      });
    }
  } catch (error) {
    // Nunca vaza o motivo: a resposta continua genérica.
    console.error("[password-reset/request] erro:", error);
  }
  return NextResponse.json(GENERIC);
}
