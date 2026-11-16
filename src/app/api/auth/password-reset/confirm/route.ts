/**
 * POST /api/auth/password-reset/confirm
 *   { email, code, newPassword }  — código de 6 dígitos ("Esqueci minha senha")
 *   { token, newPassword }        — link de uso único ("Definir minha senha")
 *
 * Confere o código (ou o link) recebido por e-mail e define a nova senha.
 * Qualquer falha responde igual (400) — sem oráculo de contas. Limite por IP e
 * por conta. O token nunca é logado.
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getClientIp, isRateLimited } from "@/lib/rate-limit";
import {
  MIN_NEW_PASSWORD_LENGTH,
  confirmPasswordReset,
  confirmSetPasswordLink,
} from "@/lib/auth/password-reset";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_IP = 20;
const MAX_PER_EMAIL = 10;

export async function POST(req: NextRequest) {
  let body: {
    email?: unknown;
    code?: unknown;
    token?: unknown;
    newPassword?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const code = typeof body.code === "string" ? body.code.trim() : "";
  const token = typeof body.token === "string" ? body.token.trim() : "";
  const newPassword =
    typeof body.newPassword === "string" ? body.newPassword : "";
  const byLink = !!token;
  if (
    newPassword.length > 200 ||
    (byLink ? token.length > 100 : !email || email.length > 200 || !code)
  ) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }
  // Limite por conta: o e-mail no código; o id do usuário (antes do ponto) no
  // link — nunca o token inteiro como chave.
  const accountKey = byLink
    ? `user:${token.split(".")[0]}`
    : `email:${email.toLowerCase()}`;

  if (
    isRateLimited(
      `reset-confirm:ip:${getClientIp(req)}`,
      WINDOW_MS,
      MAX_PER_IP,
    ) ||
    isRateLimited(`reset-confirm:${accountKey}`, WINDOW_MS, MAX_PER_EMAIL)
  ) {
    return NextResponse.json(
      { error: "Muitas tentativas. Tente novamente mais tarde." },
      { status: 429 },
    );
  }

  try {
    const result = byLink
      ? await confirmSetPasswordLink(prisma, { token, newPassword })
      : await confirmPasswordReset(prisma, { email, code, newPassword });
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
      {
        error: byLink
          ? "Este link é inválido, expirou ou já foi usado. Use “Esqueci minha senha” para receber um código."
          : "Código inválido ou expirado. Peça um novo código.",
      },
      { status: 400 },
    );
  } catch (error) {
    console.error("[password-reset/confirm] erro:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}
