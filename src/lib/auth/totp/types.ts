/**
 * Contrato de persistência do 2FA/TOTP (OSS-A7) — fundação sem Prisma: como
 * nenhuma migration existe ainda para as tabelas propostas
 * (`UserTotpCredential`/`UserTotpRecoveryCode`, ver
 * docs/legispro/oss/TOTP_2FA_ARCHITECTURE.md § 2), o serviço em service.ts
 * depende só desta interface. Uma implementação concreta sobre Prisma
 * (`PrismaTotpPersistence`) pode satisfazer este contrato numa fase futura,
 * quando a migration existir, sem o serviço mudar uma linha. Os testes
 * usam uma implementação em memória — nunca um banco real.
 */

export type TotpCredentialStatus = "PENDING" | "ACTIVE" | "DISABLED";

export interface TotpCredentialRecord {
  id: number;
  userId: number;
  /** Sempre no formato cifrado `enc:v1:...` (crypto.ts) — nunca texto puro. */
  secretEnc: string;
  status: TotpCredentialStatus;
  lastTimeStepUsed: number | null;
}

export interface TotpRecoveryCodeRecord {
  id: number;
  credentialId: number;
  codeHash: string;
  usedAt: Date | null;
}

export interface TotpPersistencePort {
  getCredentialByUserId(userId: number): Promise<TotpCredentialRecord | null>;

  /** Cria uma credencial nova em PENDING. Chamador garante que não existe
   * ACTIVE antes de chamar (guarda fica no service.ts, não aqui). */
  createPendingCredential(
    userId: number,
    secretEnc: string,
  ): Promise<TotpCredentialRecord>;

  /** Substitui o segredo de uma credencial ainda PENDING (reenrollment
   * antes da confirmação — ex.: usuário fechou a tela e recomeçou). */
  replacePendingSecret(credentialId: number, secretEnc: string): Promise<void>;

  activateCredential(credentialId: number, activatedAt: Date): Promise<void>;

  disableCredential(credentialId: number, disabledAt: Date): Promise<void>;

  recordSuccessfulVerification(
    credentialId: number,
    timeStep: number,
    usedAt: Date,
  ): Promise<void>;

  saveRecoveryCodeHashes(
    credentialId: number,
    codeHashes: string[],
  ): Promise<void>;

  getUnusedRecoveryCodes(
    credentialId: number,
  ): Promise<TotpRecoveryCodeRecord[]>;

  markRecoveryCodeUsed(id: number, usedAt: Date): Promise<void>;
}
