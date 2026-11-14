/**
 * Feature-026.1 — recuperação de senha por código enviado ao e-mail.
 *
 * - Código de 6 dígitos (`crypto.randomInt`); no banco fica só o HMAC-SHA256
 *   (chave = segredo da sessão + id do usuário), comparado em tempo constante.
 * - Vale 15 min, uso único; 5 erros invalidam; no máximo 3 pedidos por hora por
 *   conta; um pedido novo invalida os anteriores.
 * - `requestPasswordReset` NUNCA revela se o e-mail existe: o resultado é o mesmo.
 * - Conta INACTIVE/SUSPENDED não recebe código.
 * - Trocar a senha encerra as sessões antigas e limpa `mustChangePassword`.
 */
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { hashPassword } from "@/lib/auth";
import { getJwtSecret } from "@/lib/jwt-secret";
import { recordAudit } from "@/lib/audit";

export const RESET_CODE_TTL_MS = 15 * 60 * 1000;
export const RESET_MAX_ATTEMPTS = 5;
export const RESET_MAX_REQUESTS_PER_HOUR = 3;
export const MIN_NEW_PASSWORD_LENGTH = 8;

const HOUR_MS = 60 * 60 * 1000;

export function generateResetCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashResetCode(code: string, userId: number): string {
  return createHmac("sha256", `${getJwtSecret()}:${userId}`)
    .update(code)
    .digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

export type RequestResetResult =
  | { delivered: true; email: string; name: string; code: string }
  | { delivered: false };

/**
 * Cria o código e o devolve a quem chama para enviar por e-mail. `delivered:
 * false` cobre conta inexistente, inativa e limite estourado — a rota responde
 * igual nos três casos.
 */
export async function requestPasswordReset(
  prisma: PrismaClient,
  rawEmail: string,
  now: Date = new Date(),
): Promise<RequestResetResult> {
  const email = rawEmail.trim().toLowerCase();
  if (!email) return { delivered: false };

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, email: true, status: true },
  });
  if (!user || user.status === "INACTIVE" || user.status === "SUSPENDED") {
    return { delivered: false };
  }

  const recent = await prisma.passwordResetCode.count({
    where: {
      userId: user.id,
      createdAt: { gt: new Date(now.getTime() - HOUR_MS) },
    },
  });
  if (recent >= RESET_MAX_REQUESTS_PER_HOUR) return { delivered: false };

  const code = generateResetCode();
  await prisma.$transaction(async (tx) => {
    await tx.passwordResetCode.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: now },
    });
    await tx.passwordResetCode.create({
      data: {
        userId: user.id,
        codeHash: hashResetCode(code, user.id),
        expiresAt: new Date(now.getTime() + RESET_CODE_TTL_MS),
      },
    });
  });
  return { delivered: true, email: user.email, name: user.name, code };
}

export type ConfirmResetResult =
  | { ok: true }
  | {
      ok: false;
      reason: "INVALID_CODE" | "WEAK_PASSWORD";
    };

/**
 * Confere o código e troca a senha. Qualquer falha de código responde
 * `INVALID_CODE` (conta inexistente, código errado, vencido, usado ou com as
 * tentativas esgotadas) — sem oráculo para enumerar contas.
 */
export async function confirmPasswordReset(
  prisma: PrismaClient,
  input: { email: string; code: string; newPassword: string },
  now: Date = new Date(),
): Promise<ConfirmResetResult> {
  if (input.newPassword.length < MIN_NEW_PASSWORD_LENGTH) {
    return { ok: false, reason: "WEAK_PASSWORD" };
  }
  const email = input.email.trim().toLowerCase();
  const code = input.code.trim();
  if (!email || !/^\d{6}$/.test(code)) {
    return { ok: false, reason: "INVALID_CODE" };
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, status: true },
  });
  if (!user || user.status === "INACTIVE" || user.status === "SUSPENDED") {
    return { ok: false, reason: "INVALID_CODE" };
  }

  const record = await prisma.passwordResetCode.findFirst({
    where: { userId: user.id, usedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: "desc" },
  });
  if (!record || record.attempts >= RESET_MAX_ATTEMPTS) {
    return { ok: false, reason: "INVALID_CODE" };
  }

  // Feature-031.7 — a tentativa é reivindicada ANTES de comparar, com o limite
  // na própria instrução (`attempts < máximo` + incremento atômico). Antes era
  // "lê, soma 1, grava": requisições em paralelo liam o mesmo valor e passavam
  // de 5 tentativas. Agora, com N em paralelo, no máximo RESET_MAX_ATTEMPTS
  // chegam a comparar o código.
  const claimedAttempt = await prisma.passwordResetCode.updateMany({
    where: {
      id: record.id,
      usedAt: null,
      attempts: { lt: RESET_MAX_ATTEMPTS },
    },
    data: { attempts: { increment: 1 } },
  });
  if (claimedAttempt.count !== 1) {
    return { ok: false, reason: "INVALID_CODE" };
  }

  if (!safeEqualHex(record.codeHash, hashResetCode(code, user.id))) {
    // Ao esgotar as tentativas, o código deixa de valer.
    await prisma.passwordResetCode.updateMany({
      where: {
        id: record.id,
        usedAt: null,
        attempts: { gte: RESET_MAX_ATTEMPTS },
      },
      data: { usedAt: now },
    });
    return { ok: false, reason: "INVALID_CODE" };
  }

  const passwordHash = await hashPassword(input.newPassword);
  const consumed = await prisma.$transaction(async (tx) => {
    // Uso único mesmo com duas confirmações simultâneas.
    const claimed = await tx.passwordResetCode.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) return false;
    await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        mustChangePassword: false,
        sessionsInvalidatedAt: now,
      },
    });
    await recordAudit(
      {
        actorId: user.id,
        action: "PASSWORD_RESET_CODE",
        entityType: "User",
        entityId: user.id,
      },
      tx,
    );
    return true;
  });
  return consumed ? { ok: true } : { ok: false, reason: "INVALID_CODE" };
}
