/**
 * Geração/verificação de código TOTP (OSS-A7), envolvendo otplib@13.5.0.
 * Wrapper fino — nenhuma lógica de persistência aqui (isso é service.ts).
 *
 * otplib@13 reescreveu a API por completo (plugins de crypto/base32) em
 * relação a versões antigas mais comuns em tutoriais. Usa-se aqui a API
 * funcional de topo (generateSecret/generateURI/generate/verify, de
 * "otplib" direto) — já usa NobleCryptoPlugin + ScureBase32Plugin por
 * padrão. A classe `TOTP` exportada pela lib exige os plugins explícitos no
 * construtor (sem default), por isso não foi usada aqui.
 *
 * Ver docs/legispro/oss/TOTP_2FA_ARCHITECTURE.md § 4 para o raciocínio
 * completo de cada parâmetro (epochTolerance, afterTimeStep etc.).
 */
import {
  generateSecret as otplibGenerateSecret,
  generateURI,
  generate as otplibGenerate,
  verify as otplibVerify,
} from "otplib";

export const TOTP_ISSUER = "LegisPro";
export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_DIGITS = 6;

/** RFC 6238 §5.2 — só passado ([30s atrás, 0s à frente]): um código só pode
 * ter sido gerado no passado; tolerar futuro só ajudaria quem está testando
 * o próximo código antes de ele valer. */
export const TOTP_EPOCH_TOLERANCE: [number, number] = [30, 0];

/** Base32, 20 bytes (160 bits) — acima do mínimo de 128 bits exigido pela
 * lib, mesmo padrão do Google Authenticator/Authy/1Password. */
export function generateTotpSecret(): string {
  return otplibGenerateSecret();
}

export function buildTotpOtpauthUri(params: {
  secret: string;
  accountLabel: string;
}): string {
  return generateURI({
    issuer: TOTP_ISSUER,
    label: params.accountLabel,
    secret: params.secret,
    digits: TOTP_DIGITS,
    period: TOTP_PERIOD_SECONDS,
  });
}

/** Só para os testes deste módulo/service — nenhum caller de produção deve
 * "gerar o próprio código válido", isso é o app autenticador do usuário. */
export function generateTotpTokenForTests(params: {
  secret: string;
  epoch?: number;
}): Promise<string> {
  return otplibGenerate({
    secret: params.secret,
    digits: TOTP_DIGITS,
    period: TOTP_PERIOD_SECONDS,
    epoch: params.epoch,
  });
}

export interface TotpVerifyOutcome {
  valid: boolean;
  /** RFC 6238 time step em que o código bateu — null quando inválido.
   * Persistir como `lastTimeStepUsed` para proteção contra replay na
   * próxima verificação (`afterTimeStep`). */
  timeStep: number | null;
}

export async function verifyTotpToken(params: {
  secret: string;
  token: string;
  /** Rejeita qualquer código cujo timeStep seja <= este valor — proteção
   * contra replay dentro da mesma janela de epochTolerance. */
  afterTimeStep?: number;
  epoch?: number;
}): Promise<TotpVerifyOutcome> {
  // otplib LANÇA (TokenLengthError/TokenFormatError) para uma string que
  // não tem cara de código TOTP (ex.: não são 6 dígitos) — mas o contrato
  // desta função é "isto é um código válido para este segredo?"; um valor
  // malformado (o usuário pode digitar um código de recuperação aqui, no
  // fluxo de login) É inválido, não um erro de programação. Nunca deixa
  // escapar — sempre resolve para {valid:false}, nunca lança.
  let result;
  try {
    result = await otplibVerify({
      secret: params.secret,
      token: params.token,
      digits: TOTP_DIGITS,
      period: TOTP_PERIOD_SECONDS,
      epochTolerance: TOTP_EPOCH_TOLERANCE,
      afterTimeStep: params.afterTimeStep,
      epoch: params.epoch,
    });
  } catch {
    return { valid: false, timeStep: null };
  }
  // `verify()` de nível superior aceita strategy 'totp'|'hotp' (união de
  // tipos) — nunca passamos strategy aqui (default 'totp'), então
  // `timeStep` sempre existe quando válido; a checagem abaixo só torna
  // isso explícito para o compilador sem precisar de cast.
  if (!result.valid) return { valid: false, timeStep: null };
  return {
    valid: true,
    timeStep: "timeStep" in result ? result.timeStep : null,
  };
}
