/**
 * Completar o cadastro de quem já tinha conta (Feature-049 da LeadForge, ECA
 * Digital). Mesma regra da LeadForge:
 *
 * - data válida de 18+ e declaração: grava data, momento e versão; repetir
 *   não muda nada;
 * - data de menor de 18: a conta é SUSPENSA (sessões revogadas), a data fica
 *   gravada para não ser trocada por outra tentativa, e a suspensão entra na
 *   auditoria de cada escritório da pessoa — é onde o titular vê (o LegisPro
 *   não tem notificação interna). Nada é apagado;
 * - data já registrada não é trocada pelo próprio usuário.
 *
 * Feature-074 (LeadForge): a data é OPCIONAL. Sem data, grava só a declaração
 * (momento e versão); a data pode vir depois, pelo lembrete do painel ou pelo
 * perfil (`saveOwnBirthDate`), com a mesma regra de menor de idade. Nunca se
 * presume 18 anos nem se marca a data como verificada.
 */

import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import {
  ADULT_DECLARATION_VERSION,
  birthDateToDbValue,
  checkBirthDate,
  parseBirthDate,
  UNDERAGE_MESSAGE,
} from "./age";

export type AdultCompletionResult =
  | { outcome: "declared" }
  | { outcome: "already_declared" }
  | { outcome: "blocked"; message: string }
  | { outcome: "invalid"; message: string }
  | { outcome: "conflict"; message: string };

const DATE_LOCKED_MESSAGE =
  "A data de nascimento já está registrada. Para corrigir, fale com o administrador do escritório.";

function sameDay(a: Date, b: Date): boolean {
  return a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);
}

/** Data ausente ou em branco: a pessoa preferiu não informar agora. */
function isBlank(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "")
  );
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/**
 * Data de menor de 18: suspende a conta (sessões revogadas), grava a data para
 * não ser trocada por outra tentativa e registra a suspensão na auditoria de
 * cada escritório (sem a data). Nada é apagado. Devolve se suspendeu.
 */
async function suspendUnderage(
  tx: Tx,
  user: { id: number; status: string; birthDate: Date | null },
  minorBirth: Date,
  now: Date,
  where: { adultDeclaredAt?: null } = {},
): Promise<boolean> {
  const blocked = await tx.user.updateMany({
    where: {
      id: user.id,
      ...where,
      status: { notIn: ["INACTIVE", "SUSPENDED"] },
    },
    data: {
      status: "SUSPENDED",
      active: false,
      sessionsInvalidatedAt: now,
      birthDate: user.birthDate ?? minorBirth,
    },
  });
  if (blocked.count !== 1) return false;
  const memberships = await tx.tenantMembership.findMany({
    where: { userId: user.id },
    select: { tenantId: true },
  });
  // Sem a data na trilha (minimização): só o motivo.
  for (const m of memberships.length ? memberships : [{ tenantId: null }]) {
    await recordAudit(
      {
        actorId: user.id,
        tenantId: m.tenantId,
        action: "USER_BLOCKED_UNDERAGE",
        entityType: "User",
        entityId: user.id,
        changes: { status: { from: user.status, to: "SUSPENDED" } },
      },
      tx,
    );
  }
  return true;
}

async function loadSubject(userId: number) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      kind: true,
      status: true,
      birthDate: true,
      adultDeclaredAt: true,
    },
  });
  if (
    !user ||
    user.kind !== "HUMAN" ||
    user.status === "INACTIVE" ||
    user.status === "SUSPENDED"
  ) {
    return null;
  }
  return user;
}

export async function completeAdultDeclaration(input: {
  userId: number;
  /** Opcional (Feature-074). Informada, vale a regra completa. */
  birthDate?: unknown;
  now: Date;
}): Promise<AdultCompletionResult> {
  const withDate = !isBlank(input.birthDate);
  const check = withDate ? checkBirthDate(input.birthDate, input.now) : null;
  if (check && !check.ok && check.problem !== "underage") {
    return { outcome: "invalid", message: check.message };
  }

  const user = await loadSubject(input.userId);
  if (!user) return { outcome: "invalid", message: "Conta indisponível." };
  if (user.adultDeclaredAt) return { outcome: "already_declared" };

  if (check && !check.ok) {
    const minorBirth = parseBirthDate(input.birthDate);
    if (!minorBirth) return { outcome: "invalid", message: check.message };
    await prisma.$transaction((tx) =>
      suspendUnderage(tx, user, birthDateToDbValue(minorBirth), input.now, {
        adultDeclaredAt: null,
      }),
    );
    return { outcome: "blocked", message: UNDERAGE_MESSAGE };
  }

  const birthDate = check?.ok ? birthDateToDbValue(check.birthDate) : null;
  if (birthDate && user.birthDate && !sameDay(user.birthDate, birthDate)) {
    return { outcome: "conflict", message: DATE_LOCKED_MESSAGE };
  }
  const saved = await prisma.user.updateMany({
    where: { id: user.id, adultDeclaredAt: null },
    data: {
      ...(birthDate ? { birthDate } : {}),
      adultDeclaredAt: input.now,
      adultDeclarationVersion: ADULT_DECLARATION_VERSION,
    },
  });
  return saved.count === 1
    ? { outcome: "declared" }
    : { outcome: "already_declared" };
}

export type BirthDateSaveResult =
  | { outcome: "saved" }
  | { outcome: "blocked"; message: string }
  | { outcome: "invalid"; message: string }
  | { outcome: "conflict"; message: string };

/**
 * Feature-074: a própria pessoa informa a data depois (lembrete ou perfil).
 * Só grava se ainda não houver data; nunca troca a registrada. Menor de 18 →
 * mesma suspensão da declaração. Não mexe na declaração já feita.
 */
export async function saveOwnBirthDate(input: {
  userId: number;
  birthDate: unknown;
  now: Date;
}): Promise<BirthDateSaveResult> {
  const check = checkBirthDate(input.birthDate, input.now);
  if (!check.ok && check.problem !== "underage") {
    return { outcome: "invalid", message: check.message };
  }
  const user = await loadSubject(input.userId);
  if (!user) return { outcome: "invalid", message: "Conta indisponível." };

  if (!check.ok) {
    const minorBirth = parseBirthDate(input.birthDate);
    if (!minorBirth) return { outcome: "invalid", message: check.message };
    await prisma.$transaction((tx) =>
      suspendUnderage(tx, user, birthDateToDbValue(minorBirth), input.now),
    );
    return { outcome: "blocked", message: UNDERAGE_MESSAGE };
  }

  const birthDate = birthDateToDbValue(check.birthDate);
  if (user.birthDate) {
    return sameDay(user.birthDate, birthDate)
      ? { outcome: "saved" }
      : { outcome: "conflict", message: DATE_LOCKED_MESSAGE };
  }
  const saved = await prisma.user.updateMany({
    where: { id: user.id, birthDate: null },
    data: { birthDate },
  });
  return saved.count === 1
    ? { outcome: "saved" }
    : { outcome: "conflict", message: DATE_LOCKED_MESSAGE };
}
