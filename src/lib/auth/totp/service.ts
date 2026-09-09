/**
 * Orquestração do fluxo de 2FA/TOTP (OSS-A7) — fundação. Nenhuma função
 * aqui chama Prisma diretamente: recebe um `TotpPersistencePort` (types.ts)
 * injetado pelo chamador. Nenhuma rota de API chama isto ainda.
 *
 * Ver docs/legispro/oss/TOTP_2FA_ARCHITECTURE.md § 7 para o fluxo completo.
 */
import { decryptTotpSecret, encryptTotpSecret } from "./crypto";
import {
  buildTotpOtpauthUri,
  generateTotpSecret,
  verifyTotpToken,
} from "./secret";
import { generateTotpQrCodeDataUrl } from "./qrcode";
import {
  generateRecoveryCodes,
  hashRecoveryCode,
  verifyRecoveryCode,
} from "./recovery-codes";
import type { TotpPersistencePort } from "./types";

export class TotpAlreadyActiveError extends Error {
  constructor() {
    super(
      "2FA já está ativo para este usuário — desative antes de gerar um novo segredo.",
    );
    this.name = "TotpAlreadyActiveError";
  }
}

export class TotpNoPendingEnrollmentError extends Error {
  constructor() {
    super(
      "Nenhum enrollment de 2FA pendente para este usuário — inicie um novo.",
    );
    this.name = "TotpNoPendingEnrollmentError";
  }
}

export class TotpNotActiveError extends Error {
  constructor() {
    super("2FA não está ativo para este usuário.");
    this.name = "TotpNotActiveError";
  }
}

export class TotpInvalidTokenError extends Error {
  constructor() {
    super("Código inválido.");
    this.name = "TotpInvalidTokenError";
  }
}

export interface StartTotpEnrollmentResult {
  otpauthUri: string;
  qrCodeDataUrl: string;
}

/**
 * Inicia (ou reinicia) um enrollment de 2FA. Nunca mexe no estado efetivo
 * do usuário — ninguém é afetado até `confirmTotpEnrollment`. Lança se já
 * existir uma credencial ACTIVE (trocar de segredo exige desativar o 2FA
 * atual primeiro — nunca uma substituição silenciosa).
 */
export async function startTotpEnrollment(params: {
  userId: number;
  accountLabel: string;
  persistence: TotpPersistencePort;
}): Promise<StartTotpEnrollmentResult> {
  const { userId, accountLabel, persistence } = params;
  const existing = await persistence.getCredentialByUserId(userId);
  if (existing?.status === "ACTIVE") {
    throw new TotpAlreadyActiveError();
  }

  const secret = generateTotpSecret();
  const secretEnc = encryptTotpSecret(secret);

  if (existing?.status === "PENDING") {
    await persistence.replacePendingSecret(existing.id, secretEnc);
  } else {
    await persistence.createPendingCredential(userId, secretEnc);
  }

  const otpauthUri = buildTotpOtpauthUri({ secret, accountLabel });
  const qrCodeDataUrl = await generateTotpQrCodeDataUrl(otpauthUri);
  return { otpauthUri, qrCodeDataUrl };
}

export interface ConfirmTotpEnrollmentResult {
  recoveryCodes: string[];
}

/**
 * Confirma um enrollment pendente com um código válido. Só marca a
 * credencial ACTIVE depois de `verifyTotpToken` retornar `valid: true` —
 * nunca antes. Gera e devolve os códigos de recuperação em texto puro
 * (só nesta resposta — o chamador deve mostrá-los uma vez e nunca logá-los).
 */
export async function confirmTotpEnrollment(params: {
  userId: number;
  token: string;
  persistence: TotpPersistencePort;
  now?: Date;
}): Promise<ConfirmTotpEnrollmentResult> {
  const { userId, token, persistence } = params;
  const now = params.now ?? new Date();

  const credential = await persistence.getCredentialByUserId(userId);
  if (!credential || credential.status !== "PENDING") {
    throw new TotpNoPendingEnrollmentError();
  }

  const secret = decryptTotpSecret(credential.secretEnc);
  const result = await verifyTotpToken({
    secret,
    token,
    epoch: Math.floor(now.getTime() / 1000),
  });
  if (!result.valid) {
    throw new TotpInvalidTokenError();
  }

  await persistence.activateCredential(credential.id, now);
  if (result.timeStep !== null) {
    await persistence.recordSuccessfulVerification(
      credential.id,
      result.timeStep,
      now,
    );
  }

  const recoveryCodes = generateRecoveryCodes();
  const hashes = await Promise.all(recoveryCodes.map(hashRecoveryCode));
  await persistence.saveRecoveryCodeHashes(credential.id, hashes);

  return { recoveryCodes };
}

export interface VerifyTotpLoginResult {
  valid: boolean;
  usedRecoveryCode: boolean;
}

/**
 * Verifica um código no momento do login (TOTP ou, em fallback, um código
 * de recuperação). Só considera credenciais ACTIVE. Fora de escopo desta
 * fase ligar isto a `/api/auth/login` (nenhuma rota chama isto ainda).
 */
export async function verifyTotpLogin(params: {
  userId: number;
  token: string;
  persistence: TotpPersistencePort;
  now?: Date;
}): Promise<VerifyTotpLoginResult> {
  const { userId, token, persistence } = params;
  const now = params.now ?? new Date();

  const credential = await persistence.getCredentialByUserId(userId);
  if (!credential || credential.status !== "ACTIVE") {
    throw new TotpNotActiveError();
  }

  const secret = decryptTotpSecret(credential.secretEnc);
  const totpResult = await verifyTotpToken({
    secret,
    token,
    afterTimeStep: credential.lastTimeStepUsed ?? undefined,
    epoch: Math.floor(now.getTime() / 1000),
  });
  if (totpResult.valid) {
    if (totpResult.timeStep !== null) {
      await persistence.recordSuccessfulVerification(
        credential.id,
        totpResult.timeStep,
        now,
      );
    }
    return { valid: true, usedRecoveryCode: false };
  }

  const unusedCodes = await persistence.getUnusedRecoveryCodes(credential.id);
  for (const recoveryCode of unusedCodes) {
    if (await verifyRecoveryCode(token, recoveryCode.codeHash)) {
      await persistence.markRecoveryCodeUsed(recoveryCode.id, now);
      return { valid: true, usedRecoveryCode: true };
    }
  }

  return { valid: false, usedRecoveryCode: false };
}

/** Desativa o 2FA (histórico auditável — a linha nunca é apagada). */
export async function disableTotp(params: {
  userId: number;
  persistence: TotpPersistencePort;
  now?: Date;
}): Promise<void> {
  const { userId, persistence } = params;
  const now = params.now ?? new Date();
  const credential = await persistence.getCredentialByUserId(userId);
  if (!credential || credential.status !== "ACTIVE") {
    throw new TotpNotActiveError();
  }
  await persistence.disableCredential(credential.id, now);
}
