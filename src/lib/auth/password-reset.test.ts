import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  confirmPasswordReset,
  hashResetCode,
  RESET_MAX_ATTEMPTS,
} from "./password-reset";

vi.mock("@/lib/audit", () => ({ recordAudit: vi.fn() }));

const USER_ID = 7;

/** Banco simulado com `updateMany` condicional e atômico, como o Postgres:
 * a condição é reavaliada no momento da escrita, uma de cada vez. */
function fakePrisma(initialAttempts = 0) {
  const row = {
    id: 1,
    userId: USER_ID,
    codeHash: hashResetCode("123456", USER_ID),
    attempts: initialAttempts,
    usedAt: null as Date | null,
    expiresAt: new Date(Date.now() + 600_000),
    createdAt: new Date(),
  };
  const comparisons: number[] = [];
  const prisma = {
    user: {
      findUnique: vi.fn(async () => ({ id: USER_ID, status: "ACTIVE" })),
    },
    passwordResetCode: {
      findFirst: vi.fn(async () => (row.usedAt ? null : { ...row })),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: {
            usedAt?: null;
            attempts?: { lt?: number; gte?: number };
          };
          data: { attempts?: { increment: number }; usedAt?: Date };
        }) => {
          // yield: deixa as demais requisições entrarem antes de escrever
          await Promise.resolve();
          if (where.usedAt === null && row.usedAt !== null) return { count: 0 };
          if (
            where.attempts?.lt !== undefined &&
            !(row.attempts < where.attempts.lt)
          )
            return { count: 0 };
          if (
            where.attempts?.gte !== undefined &&
            !(row.attempts >= where.attempts.gte)
          )
            return { count: 0 };
          if (data.attempts) {
            row.attempts += data.attempts.increment;
            comparisons.push(row.attempts);
          }
          if (data.usedAt) row.usedAt = data.usedAt;
          return { count: 1 };
        },
      ),
    },
    $transaction: vi.fn(async () => true),
  };
  return { prisma: prisma as unknown as PrismaClient, row, comparisons };
}

describe("confirmPasswordReset — tentativas atômicas (Feature-031.7)", () => {
  it("20 tentativas erradas em paralelo: no máximo RESET_MAX_ATTEMPTS chegam a comparar o código", async () => {
    const { prisma, row, comparisons } = fakePrisma();

    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        confirmPasswordReset(prisma, {
          email: "a@x.com",
          code: "000000",
          newPassword: "senha-nova-123456",
        }),
      ),
    );

    expect(results.every((r) => r.ok === false)).toBe(true);
    // Antes: "lê, soma 1, grava" deixava passar de 5 em paralelo.
    expect(row.attempts).toBe(RESET_MAX_ATTEMPTS);
    expect(comparisons).toHaveLength(RESET_MAX_ATTEMPTS);
    // Esgotadas, o código deixa de valer.
    expect(row.usedAt).not.toBeNull();
  });

  it("código esgotado não vale nem com o código CERTO", async () => {
    const { prisma } = fakePrisma(RESET_MAX_ATTEMPTS);
    const result = await confirmPasswordReset(prisma, {
      email: "a@x.com",
      code: "123456",
      newPassword: "senha-nova-123456",
    });
    expect(result).toEqual({ ok: false, reason: "INVALID_CODE" });
  });

  it("código certo dentro do limite troca a senha", async () => {
    const { prisma } = fakePrisma(2);
    const result = await confirmPasswordReset(prisma, {
      email: "a@x.com",
      code: "123456",
      newPassword: "senha-nova-123456",
    });
    expect(result).toEqual({ ok: true });
  });
});
