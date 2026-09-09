/**
 * Fake em memória do TotpPersistencePort — usado só pelos testes de
 * service.ts. Nunca importado por código de produção. Sufixo
 * `.test-support.ts` (fora do glob `*.test.ts` do vitest.config.ts) para
 * não ser coletado como suíte própria, sem testes.
 */
import type {
  TotpCredentialRecord,
  TotpPersistencePort,
  TotpRecoveryCodeRecord,
} from "./types";

export class InMemoryTotpPersistence implements TotpPersistencePort {
  private credentials: TotpCredentialRecord[] = [];
  private recoveryCodes: TotpRecoveryCodeRecord[] = [];
  private nextCredentialId = 1;
  private nextRecoveryCodeId = 1;

  async getCredentialByUserId(
    userId: number,
  ): Promise<TotpCredentialRecord | null> {
    return this.credentials.find((c) => c.userId === userId) ?? null;
  }

  async createPendingCredential(
    userId: number,
    secretEnc: string,
  ): Promise<TotpCredentialRecord> {
    const record: TotpCredentialRecord = {
      id: this.nextCredentialId++,
      userId,
      secretEnc,
      status: "PENDING",
      lastTimeStepUsed: null,
    };
    this.credentials.push(record);
    return record;
  }

  async replacePendingSecret(
    credentialId: number,
    secretEnc: string,
  ): Promise<void> {
    const record = this.mustFind(credentialId);
    record.secretEnc = secretEnc;
  }

  async activateCredential(credentialId: number): Promise<void> {
    const record = this.mustFind(credentialId);
    record.status = "ACTIVE";
  }

  async disableCredential(credentialId: number): Promise<void> {
    const record = this.mustFind(credentialId);
    record.status = "DISABLED";
  }

  async recordSuccessfulVerification(
    credentialId: number,
    timeStep: number,
  ): Promise<void> {
    const record = this.mustFind(credentialId);
    record.lastTimeStepUsed = timeStep;
  }

  async saveRecoveryCodeHashes(
    credentialId: number,
    codeHashes: string[],
  ): Promise<void> {
    for (const codeHash of codeHashes) {
      this.recoveryCodes.push({
        id: this.nextRecoveryCodeId++,
        credentialId,
        codeHash,
        usedAt: null,
      });
    }
  }

  async getUnusedRecoveryCodes(
    credentialId: number,
  ): Promise<TotpRecoveryCodeRecord[]> {
    return this.recoveryCodes.filter(
      (c) => c.credentialId === credentialId && c.usedAt === null,
    );
  }

  async markRecoveryCodeUsed(id: number, usedAt: Date): Promise<void> {
    const record = this.recoveryCodes.find((c) => c.id === id);
    if (record) record.usedAt = usedAt;
  }

  private mustFind(credentialId: number): TotpCredentialRecord {
    const record = this.credentials.find((c) => c.id === credentialId);
    if (!record)
      throw new Error(`Credencial ${credentialId} não existe no fake.`);
    return record;
  }
}
