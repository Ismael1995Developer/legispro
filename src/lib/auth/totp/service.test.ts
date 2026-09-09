import { describe, it, expect, beforeEach, afterEach } from "vitest";
import crypto from "node:crypto";
import { InMemoryTotpPersistence } from "./in-memory-persistence.test-support";
import { generateTotpTokenForTests } from "./secret";
import type { TotpPersistencePort } from "./types";
import {
  TotpAlreadyActiveError,
  TotpInvalidTokenError,
  TotpNoPendingEnrollmentError,
  TotpNotActiveError,
  confirmTotpEnrollment,
  disableTotp,
  startTotpEnrollment,
  verifyTotpLogin,
} from "./service";

const ORIGINAL_KEY = process.env.TOTP_ENCRYPTION_KEY;

function extractSecretFromUri(otpauthUri: string): string {
  const secret = new URL(otpauthUri).searchParams.get("secret");
  if (!secret) throw new Error("URI de teste sem secret — corrigir o teste.");
  return secret;
}

describe("totp/service (fundação — sem Prisma real)", () => {
  let persistence: TotpPersistencePort;

  beforeEach(() => {
    // Base64 canônico de 32 bytes — único formato aceito desde a correção
    // do review (Codex, PR #9); ver src/lib/auth/totp/crypto.ts.
    process.env.TOTP_ENCRYPTION_KEY = crypto.randomBytes(32).toString("base64");
    persistence = new InMemoryTotpPersistence();
  });
  afterEach(() => {
    process.env.TOTP_ENCRYPTION_KEY = ORIGINAL_KEY;
  });

  describe("startTotpEnrollment", () => {
    it("cria uma credencial PENDING e devolve URI + QR code — sem ativar nada", async () => {
      const result = await startTotpEnrollment({
        userId: 1,
        accountLabel: "usuario@example.com",
        persistence,
      });
      expect(result.otpauthUri).toMatch(/^otpauth:\/\/totp\//);
      expect(result.qrCodeDataUrl.startsWith("data:image/png;base64,")).toBe(
        true,
      );

      const credential = await persistence.getCredentialByUserId(1);
      expect(credential?.status).toBe("PENDING");
    });

    it("lança TotpAlreadyActiveError se já existe uma credencial ACTIVE", async () => {
      const { otpauthUri } = await startTotpEnrollment({
        userId: 1,
        accountLabel: "usuario@example.com",
        persistence,
      });
      const secret = extractSecretFromUri(otpauthUri);
      const token = await generateTotpTokenForTests({ secret });
      await confirmTotpEnrollment({ userId: 1, token, persistence });

      await expect(
        startTotpEnrollment({
          userId: 1,
          accountLabel: "usuario@example.com",
          persistence,
        }),
      ).rejects.toThrow(TotpAlreadyActiveError);
    });

    it("reiniciar um enrollment PENDING troca o segredo — o código do primeiro segredo para de funcionar", async () => {
      const first = await startTotpEnrollment({
        userId: 1,
        accountLabel: "usuario@example.com",
        persistence,
      });
      const firstSecret = extractSecretFromUri(first.otpauthUri);

      const second = await startTotpEnrollment({
        userId: 1,
        accountLabel: "usuario@example.com",
        persistence,
      });
      expect(second.otpauthUri).not.toBe(first.otpauthUri);

      const tokenFromFirstSecret = await generateTotpTokenForTests({
        secret: firstSecret,
      });
      await expect(
        confirmTotpEnrollment({
          userId: 1,
          token: tokenFromFirstSecret,
          persistence,
        }),
      ).rejects.toThrow(TotpInvalidTokenError);

      // ainda só existe UMA credencial (a substituição não duplicou linha)
      const credential = await persistence.getCredentialByUserId(1);
      expect(credential?.status).toBe("PENDING");
    });
  });

  describe("confirmTotpEnrollment", () => {
    it("lança TotpNoPendingEnrollmentError sem enrollment iniciado", async () => {
      await expect(
        confirmTotpEnrollment({ userId: 99, token: "123456", persistence }),
      ).rejects.toThrow(TotpNoPendingEnrollmentError);
    });

    it("código errado lança TotpInvalidTokenError e NÃO ativa a credencial", async () => {
      await startTotpEnrollment({
        userId: 1,
        accountLabel: "usuario@example.com",
        persistence,
      });

      await expect(
        confirmTotpEnrollment({ userId: 1, token: "000000", persistence }),
      ).rejects.toThrow(TotpInvalidTokenError);

      const credential = await persistence.getCredentialByUserId(1);
      expect(credential?.status).toBe("PENDING");
    });

    it("código correto ativa a credencial e devolve 8 códigos de recuperação únicos", async () => {
      const { otpauthUri } = await startTotpEnrollment({
        userId: 1,
        accountLabel: "usuario@example.com",
        persistence,
      });
      const secret = extractSecretFromUri(otpauthUri);
      const token = await generateTotpTokenForTests({ secret });

      const result = await confirmTotpEnrollment({
        userId: 1,
        token,
        persistence,
      });
      expect(result.recoveryCodes).toHaveLength(8);
      expect(new Set(result.recoveryCodes).size).toBe(8);

      const credential = await persistence.getCredentialByUserId(1);
      expect(credential?.status).toBe("ACTIVE");
    });
  });

  describe("verifyTotpLogin", () => {
    async function enrollAndActivate(userId: number) {
      const { otpauthUri } = await startTotpEnrollment({
        userId,
        accountLabel: `user-${userId}@example.com`,
        persistence,
      });
      const secret = extractSecretFromUri(otpauthUri);
      const token = await generateTotpTokenForTests({ secret });
      const { recoveryCodes } = await confirmTotpEnrollment({
        userId,
        token,
        persistence,
      });
      return { secret, recoveryCodes };
    }

    it("lança TotpNotActiveError se o usuário não tem 2FA ativo", async () => {
      await expect(
        verifyTotpLogin({ userId: 42, token: "123456", persistence }),
      ).rejects.toThrow(TotpNotActiveError);
    });

    it("aceita um código TOTP válido", async () => {
      const { secret } = await enrollAndActivate(1);
      // `enrollAndActivate` já consome o timeStep atual (confirmação do
      // enrollment) — gera o código do PRÓXIMO período (replay protection
      // bloquearia corretamente um código do mesmo timeStep já usado).
      const nextPeriod = Math.floor(Date.now() / 1000) + 30;
      const token = await generateTotpTokenForTests({
        secret,
        epoch: nextPeriod,
      });
      const result = await verifyTotpLogin({
        userId: 1,
        token,
        persistence,
        now: new Date(nextPeriod * 1000),
      });
      expect(result).toEqual({ valid: true, usedRecoveryCode: false });
    });

    it("rejeita reuso do mesmo código TOTP (replay) num segundo login", async () => {
      const { secret } = await enrollAndActivate(1);
      const nextPeriod = Math.floor(Date.now() / 1000) + 30;
      const token = await generateTotpTokenForTests({
        secret,
        epoch: nextPeriod,
      });

      const firstLogin = await verifyTotpLogin({
        userId: 1,
        token,
        persistence,
        now: new Date(nextPeriod * 1000),
      });
      expect(firstLogin.valid).toBe(true);

      const secondLogin = await verifyTotpLogin({
        userId: 1,
        token,
        persistence,
      });
      expect(secondLogin.valid).toBe(false);
    });

    it("aceita um código de recuperação válido e o consome (uso único)", async () => {
      const { recoveryCodes } = await enrollAndActivate(1);
      const [code] = recoveryCodes;

      const first = await verifyTotpLogin({
        userId: 1,
        token: code,
        persistence,
      });
      expect(first).toEqual({ valid: true, usedRecoveryCode: true });

      const second = await verifyTotpLogin({
        userId: 1,
        token: code,
        persistence,
      });
      expect(second.valid).toBe(false);
    });

    it("rejeita um código qualquer que não é nem TOTP válido nem código de recuperação", async () => {
      await enrollAndActivate(1);
      const result = await verifyTotpLogin({
        userId: 1,
        token: "not-a-code",
        persistence,
      });
      expect(result).toEqual({ valid: false, usedRecoveryCode: false });
    });
  });

  describe("disableTotp", () => {
    it("lança TotpNotActiveError se não há 2FA ativo", async () => {
      await expect(disableTotp({ userId: 1, persistence })).rejects.toThrow(
        TotpNotActiveError,
      );
    });

    it("desativa uma credencial ACTIVE (mantém a linha — status DISABLED)", async () => {
      const { otpauthUri } = await startTotpEnrollment({
        userId: 1,
        accountLabel: "usuario@example.com",
        persistence,
      });
      const secret = extractSecretFromUri(otpauthUri);
      const token = await generateTotpTokenForTests({ secret });
      await confirmTotpEnrollment({ userId: 1, token, persistence });

      await disableTotp({ userId: 1, persistence });

      const credential = await persistence.getCredentialByUserId(1);
      expect(credential?.status).toBe("DISABLED");
      await expect(
        verifyTotpLogin({ userId: 1, token, persistence }),
      ).rejects.toThrow(TotpNotActiveError);
    });
  });
});
