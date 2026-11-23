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

export async function completeAdultDeclaration(input: {
  userId: number;
  birthDate: unknown;
  now: Date;
}): Promise<AdultCompletionResult> {
  const check = checkBirthDate(input.birthDate, input.now);
  if (!check.ok && check.problem !== "underage") {
    return { outcome: "invalid", message: check.message };
  }

  const user = await prisma.user.findUnique({
    where: { id: input.userId },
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
    return { outcome: "invalid", message: "Conta indisponível." };
  }
  if (user.adultDeclaredAt) return { outcome: "already_declared" };

  if (!check.ok) {
    const minorBirth = parseBirthDate(input.birthDate);
    if (!minorBirth) return { outcome: "invalid", message: check.message };
    await prisma.$transaction(async (tx) => {
      const blocked = await tx.user.updateMany({
        where: {
          id: user.id,
          adultDeclaredAt: null,
          status: { notIn: ["INACTIVE", "SUSPENDED"] },
        },
        data: {
          status: "SUSPENDED",
          active: false,
          sessionsInvalidatedAt: input.now,
          birthDate: user.birthDate ?? birthDateToDbValue(minorBirth),
        },
      });
      if (blocked.count !== 1) return;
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
    });
    return { outcome: "blocked", message: UNDERAGE_MESSAGE };
  }

  const birthDate = birthDateToDbValue(check.birthDate);
  if (user.birthDate && !sameDay(user.birthDate, birthDate)) {
    return { outcome: "conflict", message: DATE_LOCKED_MESSAGE };
  }
  const saved = await prisma.user.updateMany({
    where: { id: user.id, adultDeclaredAt: null },
    data: {
      birthDate,
      adultDeclaredAt: input.now,
      adultDeclarationVersion: ADULT_DECLARATION_VERSION,
    },
  });
  return saved.count === 1
    ? { outcome: "declared" }
    : { outcome: "already_declared" };
}
