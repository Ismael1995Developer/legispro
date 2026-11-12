/**
 * POST /api/auth/password-reset/confirm  { email, code, newPassword }
 *
 * Confere o código recebido por e-mail e define a nova senha. Qualquer falha de
 * código responde igual (400) — sem oráculo de contas. Limite por IP e por e-mail.
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getClientIp, isRateLimited } from "@/lib/rate-limit";
import {
  MIN_NEW_PASSWORD_LENGTH,
  confirmPasswordReset,
} from "@/lib/auth/password-reset";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_IP = 20;
const MAX_PER_EMAIL = 10;

export async function POST(req: NextRequest) {
  let body: { email?: unknown; code?: unknown; newPassword?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const code = typeof body.code === "string" ? body.code.trim() : "";
  const newPassword =
    typeof body.newPassword === "string" ? body.newPassword : "";
  if (!email || email.length > 200 || !code || newPassword.length > 200) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  if (
    isRateLimited(
      `reset-confirm:ip:${getClientIp(req)}`,
      WINDOW_MS,
      MAX_PER_IP,
    ) ||
    isRateLimited(
      `reset-confirm:email:${email.toLowerCase()}`,
      WINDOW_MS,
      MAX_PER_EMAIL,
    )
  ) {
    return NextResponse.json(
      { error: "Muitas tentativas. Tente novamente mais tarde." },
      { status: 429 },
    );
  }

  try {
    const result = await confirmPasswordReset(prisma, {
      email,
      code,
      newPassword,
    });
    if (result.ok) return NextResponse.json({ ok: true });
    if (result.reason === "WEAK_PASSWORD") {
      return NextResponse.json(
        {
          error: `A nova senha deve ter ao menos ${MIN_NEW_PASSWORD_LENGTH} caracteres.`,
        },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { error: "Código inválido ou expirado. Peça um novo código." },
      { status: 400 },
    );
  } catch (error) {
    console.error("[password-reset/confirm] erro:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}
