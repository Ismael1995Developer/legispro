/**
 * Feature-074 (LeadForge): estado persistente do lembrete opcional da data de
 * nascimento. Regra em `birth-date-prompt.ts`; aqui só a gravação, sempre com
 * o relógio do servidor e com condições no próprio UPDATE (duas abas nunca
 * mostram ao mesmo tempo; tentativa repetida não conta duas vezes).
 *
 * Nada aqui grava a data em log ou auditoria. A data em si só passa por
 * `saveOwnBirthDate` (mesma regra de menor de idade da declaração).
 */

import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import {
  saveOwnBirthDate,
  type BirthDateSaveResult,
} from "./adult-declaration";
import {
  closeAfterDefer,
  initialEligibleFrom,
  PROMPT_INTERVAL_MS,
  PROMPT_MAX_SHOWINGS,
  PROMPT_RESERVATION_MS,
  promptDue,
  type PromptClosedReason,
} from "./birth-date-prompt";

/** Migration que liberou o lembrete: seu término é a data de liberação. */
export const PROMPT_RELEASE_MIGRATION = "20261216130000_birth_date_prompt_074";

let releasedAtCache: Date | null = null;

/**
 * Momento da liberação, no relógio do servidor do banco (término da
 * migration). Sem o registro (ex.: banco montado sem `migrate`), vale o
 * instante da primeira leitura, que só atrasa o lembrete.
 */
async function releasedAt(now: Date): Promise<Date> {
  if (releasedAtCache) return releasedAtCache;
  try {
    const rows = await prisma.$queryRaw<{ finished_at: Date | null }[]>`
      SELECT finished_at FROM "_prisma_migrations"
      WHERE migration_name = ${PROMPT_RELEASE_MIGRATION}
        AND finished_at IS NOT NULL
      LIMIT 1`;
    if (rows[0]?.finished_at) {
      releasedAtCache = rows[0].finished_at;
      return releasedAtCache;
    }
  } catch {
    // Sem a tabela de migrations: cai no instante atual, sem cache.
  }
  return now;
}

/** Só para testes: fixa a data de liberação (relógio controlado). */
export function setPromptReleaseForTests(at: Date | null): void {
  releasedAtCache = at;
}

export interface PromptViewer {
  userId: number;
  /** Sessão de suporte/representação: nunca mostra nem grava. */
  support: boolean;
}

async function loadSubject(userId: number) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      kind: true,
      status: true,
      createdAt: true,
      birthDate: true,
      birthDatePrompt: true,
    },
  });
}

/**
 * Cria a linha na primeira vez que a pessoa é vista (elegível 48 h depois
 * da ativação ou da liberação, o que vier por último).
 * Quem já tem data fecha com `known` na hora. Idempotente.
 */
async function ensurePrompt(userId: number, now: Date) {
  const user = await loadSubject(userId);
  if (!user) return null;
  if (user.birthDatePrompt) return { user, prompt: user.birthDatePrompt };
  const prompt = await prisma.birthDatePrompt.upsert({
    where: { userId },
    create: {
      userId,
      eligibleFrom: initialEligibleFrom(user.createdAt, await releasedAt(now)),
      ...(user.birthDate ? { closedAt: now, closedReason: "known" } : {}),
    },
    update: {},
  });
  return { user, prompt };
}

/** Só leitura: pode reservar agora? Não consome nada. */
export async function birthDatePromptDue(
  viewer: PromptViewer,
  now: Date,
): Promise<boolean> {
  if (viewer.support) return false;
  const loaded = await ensurePrompt(viewer.userId, now);
  if (!loaded || loaded.user.status !== "ACTIVE") return false;
  return promptDue(
    loaded.prompt,
    {
      kind: loaded.user.kind,
      hasBirthDate: loaded.user.birthDate !== null,
      support: viewer.support,
    },
    now,
  );
}

/**
 * Reserva por 2 min para ESTA aba. UPDATE condicional: só uma aba ganha.
 * Devolve o token, ou `null` quando não é hora (ou outra aba reservou).
 */
export async function reserveBirthDatePrompt(
  viewer: PromptViewer,
  now: Date,
): Promise<string | null> {
  if (!(await birthDatePromptDue(viewer, now))) return null;
  const since = new Date(now.getTime() - PROMPT_INTERVAL_MS);
  const token = randomBytes(18).toString("base64url");
  const reserved = await prisma.birthDatePrompt.updateMany({
    where: {
      userId: viewer.userId,
      closedAt: null,
      shownCount: { lt: PROMPT_MAX_SHOWINGS },
      eligibleFrom: { lte: now },
      AND: [
        { OR: [{ lastShownAt: null }, { lastShownAt: { lte: since } }] },
        { OR: [{ deferredAt: null }, { deferredAt: { lte: since } }] },
        { OR: [{ reservedUntil: null }, { reservedUntil: { lte: now } }] },
      ],
      user: { birthDate: null, kind: "HUMAN", status: "ACTIVE" },
    },
    data: {
      reservedUntil: new Date(now.getTime() + PROMPT_RESERVATION_MS),
      reservationToken: token,
    },
  });
  return reserved.count === 1 ? token : null;
}

/**
 * A janela ficou visível: conta UMA exibição. Token errado, vencido ou já
 * usado não conta de novo.
 */
export async function markBirthDatePromptShown(
  viewer: PromptViewer,
  token: string,
  now: Date,
): Promise<boolean> {
  if (viewer.support || !token) return false;
  const shown = await prisma.birthDatePrompt.updateMany({
    where: {
      userId: viewer.userId,
      closedAt: null,
      reservationToken: token,
      reservedUntil: { gte: now },
    },
    data: {
      shownCount: { increment: 1 },
      lastShownAt: now,
      reservedUntil: null,
      reservationToken: null,
    },
  });
  return shown.count === 1;
}

export async function closeBirthDatePrompt(
  userId: number,
  reason: PromptClosedReason,
  now: Date,
): Promise<void> {
  await prisma.birthDatePrompt.upsert({
    where: { userId },
    create: {
      userId,
      eligibleFrom: now,
      closedAt: now,
      closedReason: reason,
    },
    update: {},
  });
  await prisma.birthDatePrompt.updateMany({
    where: { userId, closedAt: null },
    data: {
      closedAt: now,
      closedReason: reason,
      reservedUntil: null,
      reservationToken: null,
    },
  });
}

/** Feature-074: a LeadForge já conhece a data do titular (sem enviar a data). */
export async function closeBirthDatePromptKnownByEmail(
  email: string,
  now: Date,
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    select: { id: true },
  });
  if (user) await closeBirthDatePrompt(user.id, "known", now);
}

export type PromptAnswer =
  { acao: "depois" } | { acao: "recusar" } | { acao: "salvar"; data: string };

export type PromptAnswerResult =
  { outcome: "deferred" | "declined" | "closed" } | BirthDateSaveResult;

/**
 * Resposta da pessoa. "depois" (também Esc e fechar) espera 48 h; na 3ª vez,
 * encerra. "recusar" encerra. "salvar" valida no servidor e encerra; data
 * inválida não muda nada; menor de 18 suspende como na declaração.
 */
export async function answerBirthDatePrompt(
  viewer: PromptViewer,
  answer: PromptAnswer,
  now: Date,
): Promise<PromptAnswerResult> {
  if (viewer.support) return { outcome: "closed" };
  if (answer.acao === "salvar") {
    const saved = await saveOwnBirthDate({
      userId: viewer.userId,
      birthDate: answer.data,
      now,
    });
    if (saved.outcome === "saved") {
      await closeBirthDatePrompt(viewer.userId, "saved", now);
    }
    return saved;
  }
  if (answer.acao === "recusar") {
    await closeBirthDatePrompt(viewer.userId, "declined", now);
    return { outcome: "declined" };
  }
  const prompt = await prisma.birthDatePrompt.findUnique({
    where: { userId: viewer.userId },
    select: { shownCount: true, closedAt: true },
  });
  if (!prompt || prompt.closedAt) return { outcome: "closed" };
  const close = closeAfterDefer(prompt.shownCount);
  await prisma.birthDatePrompt.updateMany({
    where: { userId: viewer.userId, closedAt: null },
    data: {
      deferredAt: now,
      reservedUntil: null,
      reservationToken: null,
      ...(close ? { closedAt: now, closedReason: close } : {}),
    },
  });
  return { outcome: close ? "closed" : "deferred" };
}
