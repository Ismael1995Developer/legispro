/**
 * Feature-026.1 — recuperação de senha por código enviado ao e-mail.
 *
 * - Código de 6 dígitos (`crypto.randomInt`); no banco fica só o HMAC-SHA256
 *   (chave = segredo da sessão + id do usuário), comparado em tempo constante.
 * - Vale 15 min, uso único; 5 erros invalidam; no máximo 3 pedidos por hora por
 *   conta; um pedido novo invalida os anteriores.
 * - `requestPasswordReset` NUNCA revela se o e-mail existe: o resultado é o mesmo.
 * - Conta INACTIVE/SUSPENDED não recebe código. Agente de IA também não: não
 *   tem senha, e nenhum caminho deste arquivo cria uma para ele.
 * - Trocar a senha encerra as sessões antigas e limpa `mustChangePassword`.
 */
import { isAgentKind } from "@/lib/permissions/agent-policy";
import {
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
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

const SHA256_HEX = /^[0-9a-f]{64}$/;

function safeEqualHex(a: string, b: string): boolean {
  // Sem esta checagem, texto que não é hex vira buffer vazio e "confere".
  if (!SHA256_HEX.test(a) || !SHA256_HEX.test(b)) return false;
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Conta que pode ter senha: pessoa, e não desativada nem suspensa. */
function canUsePassword<T extends { status: string; kind: string }>(
  user: T | null,
): user is T {
  return (
    !!user &&
    !isAgentKind(user.kind) &&
    user.status !== "INACTIVE" &&
    user.status !== "SUSPENDED"
  );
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
    select: { id: true, name: true, email: true, status: true, kind: true },
  });
  if (!canUsePassword(user)) {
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

type ResetRecord = { id: string; attempts: number };

/**
 * Reivindica uma tentativa ANTES de comparar (Feature-031.7), com o limite na
 * própria instrução (`attempts < máximo` + incremento atômico): com N pedidos
 * em paralelo, no máximo RESET_MAX_ATTEMPTS chegam a comparar. Ao errar e
 * esgotar as tentativas, o registro deixa de valer.
 */
async function claimAndVerify(
  prisma: PrismaClient,
  record: ResetRecord,
  storedHash: string,
  expectedHash: string,
  now: Date,
): Promise<boolean> {
  if (record.attempts >= RESET_MAX_ATTEMPTS) return false;
  const claimedAttempt = await prisma.passwordResetCode.updateMany({
    where: {
      id: record.id,
      usedAt: null,
      attempts: { lt: RESET_MAX_ATTEMPTS },
    },
    data: { attempts: { increment: 1 } },
  });
  if (claimedAttempt.count !== 1) return false;
  if (safeEqualHex(storedHash, expectedHash)) return true;
  await prisma.passwordResetCode.updateMany({
    where: {
      id: record.id,
      usedAt: null,
      attempts: { gte: RESET_MAX_ATTEMPTS },
    },
    data: { usedAt: now },
  });
  return false;
}

/** Consome o registro (uso único mesmo com duas confirmações simultâneas) e
 * grava a senha nova, encerrando as sessões antigas. */
async function consumeAndSetPassword(
  prisma: PrismaClient,
  input: {
    recordId: string;
    userId: number;
    newPassword: string;
    action: string;
  },
  now: Date,
): Promise<boolean> {
  const passwordHash = await hashPassword(input.newPassword);
  return prisma.$transaction(async (tx) => {
    const claimed = await tx.passwordResetCode.updateMany({
      where: { id: input.recordId, usedAt: null },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) return false;
    await tx.user.update({
      where: { id: input.userId },
      data: {
        passwordHash,
        mustChangePassword: false,
        sessionsInvalidatedAt: now,
      },
    });
    await recordAudit(
      {
        actorId: input.userId,
        action: input.action,
        entityType: "User",
        entityId: input.userId,
      },
      tx,
    );
    return true;
  });
}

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
    select: { id: true, status: true, kind: true },
  });
  if (!canUsePassword(user)) {
    return { ok: false, reason: "INVALID_CODE" };
  }

  // O link de "Definir minha senha" mora na mesma tabela; código digitado
  // nunca o consome nem gasta as tentativas dele.
  const record = await prisma.passwordResetCode.findFirst({
    where: {
      userId: user.id,
      usedAt: null,
      expiresAt: { gt: now },
      NOT: { codeHash: { startsWith: LINK_HASH_PREFIX } },
    },
    orderBy: { createdAt: "desc" },
  });
  if (
    !record ||
    !(await claimAndVerify(
      prisma,
      record,
      record.codeHash,
      hashResetCode(code, user.id),
      now,
    ))
  ) {
    return { ok: false, reason: "INVALID_CODE" };
  }

  const consumed = await consumeAndSetPassword(
    prisma,
    {
      recordId: record.id,
      userId: user.id,
      newPassword: input.newPassword,
      action: "PASSWORD_RESET_CODE",
    },
    now,
  );
  return consumed ? { ok: true } : { ok: false, reason: "INVALID_CODE" };
}

// ---------------------------------------------------------------------------
// Link de uso único "Definir minha senha" (boas-vindas do titular).
//
// Substitui a senha temporária escrita no e-mail. Reaproveita a tabela e as
// garantias do código: no banco fica só o HMAC (marcado com `link:` para o
// código de 6 dígitos nunca o consumir), 5 tentativas, uso único, sessões
// antigas encerradas e `mustChangePassword` limpo ao definir a senha.
// O token só existe no link do e-mail; nunca é logado nem devolvido em API.
// ---------------------------------------------------------------------------

export const LINK_HASH_PREFIX = "link:";
export const SET_PASSWORD_LINK_TTL_MS = 72 * HOUR_MS;
const LINK_TOKEN_RE = /^([1-9]\d{0,9})\.([A-Za-z0-9_-]{43})$/;

/**
 * Emite o link para o usuário definir a senha. Invalida links e códigos ainda
 * abertos dele. Devolve o token (`<userId>.<segredo>`), que vai só no e-mail.
 */
export async function issueSetPasswordLink(
  prisma: PrismaClient,
  userId: number,
  now: Date = new Date(),
): Promise<string> {
  const secret = randomBytes(32).toString("base64url");
  await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { kind: true },
    });
    if (isAgentKind(user?.kind)) {
      throw new Error("Agente de IA não define senha.");
    }
    await tx.passwordResetCode.updateMany({
      where: { userId, usedAt: null },
      data: { usedAt: now },
    });
    await tx.passwordResetCode.create({
      data: {
        userId,
        codeHash: LINK_HASH_PREFIX + hashResetCode(secret, userId),
        expiresAt: new Date(now.getTime() + SET_PASSWORD_LINK_TTL_MS),
      },
    });
  });
  return `${userId}.${secret}`;
}

/** Define a senha pelo link. Falha de link responde sempre `INVALID_CODE`. */
export async function confirmSetPasswordLink(
  prisma: PrismaClient,
  input: { token: string; newPassword: string },
  now: Date = new Date(),
): Promise<ConfirmResetResult> {
  if (input.newPassword.length < MIN_NEW_PASSWORD_LENGTH) {
    return { ok: false, reason: "WEAK_PASSWORD" };
  }
  const match = LINK_TOKEN_RE.exec(input.token.trim());
  if (!match) return { ok: false, reason: "INVALID_CODE" };
  const userId = Number(match[1]);
  const secret = match[2]!;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, status: true, kind: true },
  });
  if (!canUsePassword(user)) {
    return { ok: false, reason: "INVALID_CODE" };
  }

  const record = await prisma.passwordResetCode.findFirst({
    where: {
      userId: user.id,
      usedAt: null,
      expiresAt: { gt: now },
      codeHash: { startsWith: LINK_HASH_PREFIX },
    },
    orderBy: { createdAt: "desc" },
  });
  if (
    !record ||
    !(await claimAndVerify(
      prisma,
      record,
      record.codeHash.slice(LINK_HASH_PREFIX.length),
      hashResetCode(secret, user.id),
      now,
    ))
  ) {
    return { ok: false, reason: "INVALID_CODE" };
  }

  const consumed = await consumeAndSetPassword(
    prisma,
    {
      recordId: record.id,
      userId: user.id,
      newPassword: input.newPassword,
      action: "PASSWORD_SET_LINK",
    },
    now,
  );
  return consumed ? { ok: true } : { ok: false, reason: "INVALID_CODE" };
}

/**
 * Confere o código de 6 dígitos e o consome, sem trocar a senha.
 * Usado quando o login travou depois de 3 senhas erradas: o código libera
 * a conta e a senha continua a mesma. Qualquer falha devolve false
 * (código errado, vencido, usado ou esgotado).
 */
export async function confirmLoginUnlock(
  prisma: PrismaClient,
  input: { email: string; code: string },
  now: Date = new Date(),
): Promise<boolean> {
  const email = input.email.trim().toLowerCase();
  const code = input.code.trim();
  if (!email || !/^\d{6}$/.test(code)) return false;

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, status: true, kind: true },
  });
  if (!canUsePassword(user)) {
    return false;
  }

  const record = await prisma.passwordResetCode.findFirst({
    where: {
      userId: user.id,
      usedAt: null,
      expiresAt: { gt: now },
      NOT: { codeHash: { startsWith: LINK_HASH_PREFIX } },
    },
    orderBy: { createdAt: "desc" },
  });
  if (
    !record ||
    !(await claimAndVerify(
      prisma,
      record,
      record.codeHash,
      hashResetCode(code, user.id),
      now,
    ))
  ) {
    return false;
  }

  const claimed = await prisma.passwordResetCode.updateMany({
    where: { id: record.id, usedAt: null },
    data: { usedAt: now },
  });
  return claimed.count === 1;
}
