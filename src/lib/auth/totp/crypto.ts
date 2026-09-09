/**
 * Criptografia em repouso do segredo TOTP (OSS-A7 — fundação de 2FA).
 * AES-256-GCM, chave derivada via scrypt de um segredo **dedicado**,
 * `TOTP_ENCRYPTION_KEY` — não mais derivada de `JWT_SECRET`.
 *
 * Revisão CONS-02 (consolidação): a versão original desta função derivava a
 * chave de `JWT_SECRET` (mesma técnica de src/lib/integracoes/crypto.ts),
 * evitando uma env var nova. Corrigido após revisão crítica explícita — o
 * ponto que a derivação não resolvia:
 *
 *   `JWT_SECRET` hoje serve SIMULTANEAMENTE para assinar/verificar o JWT de
 *   sessão, o "state" do OAuth do Google, E (via derivação) a chave de
 *   segredos do Google. Adicionar o segredo TOTP à mesma derivação
 *   significa que rotacionar `JWT_SECRET` — o procedimento correto após
 *   qualquer suspeita de comprometimento, ou só higiene periódica — passa a
 *   também invalidar silenciosamente a decriptação de TODO segredo TOTP já
 *   ativo, ao mesmo tempo que derruba toda sessão e quebra os segredos do
 *   Google. Não existe como rotacionar só a chave TOTP sem rotacionar
 *   `JWT_SECRET` (efeito colateral inaceitável) nem como rotacionar
 *   `JWT_SECRET` sem precisar de uma estratégia de re-cifragem de TOTP e
 *   Google ao mesmo tempo. Isso viola diretamente o requisito explícito de
 *   "rotação futura possível" desta fase.
 *
 * `TOTP_ENCRYPTION_KEY` dedicado resolve isso: cada segredo rotaciona
 * independente dos outros, e comprometer um não expõe os demais (nem por
 * derivação, nem por rotação em cascata). Custo aceito: uma env var nova —
 * mas TOTP ainda está desativado por padrão (`feature-flag.ts`) e sem
 * nenhum dado real cifrado em produção, então este é exatamente o momento
 * de pagar esse custo, antes de existir qualquer segredo real para
 * migrar. Mesmo padrão de leitura de segredo (arquivo preferido, env como
 * fallback) já usado por `getJwtSecret()` — ver `src/lib/secrets.ts`.
 *
 * Deliberadamente não reaproveita o helper de integracoes/crypto.ts — no
 * módulo mais sensível do sistema (autenticação), um arquivo pequeno e
 * auditável sozinho vale mais que evitar ~15 linhas de duplicação com um
 * módulo de outro domínio. Ver docs/legispro/oss/TOTP_2FA_ARCHITECTURE.md § 3
 * e docs/legispro/adr/ADR-0002-totp-key-separation.md.
 *
 * Sem fallback de texto puro no decrypt: segredo TOTP é 100% novo (não
 * existe dado legado não cifrado a ser compatível), então um valor fora do
 * formato esperado é sempre erro (fail-closed), nunca tratado como segredo
 * válido.
 *
 * `getTotpEncryptionKeyMaterial()` só é chamada quando uma função deste
 * módulo é de fato invocada — não é validada no boot (`instrumentation.ts`)
 * como `JWT_SECRET` é. TOTP continua desativado por padrão; exigir esta env
 * var no boot de TODO deploy (inclusive produção, hoje sem 2FA) quebraria o
 * boot sem necessidade — fica exigida só quando/se TOTP for de fato usado.
 */
import crypto from "crypto";
import { readSecretFromFileOrEnv } from "@/lib/secrets";

const PREFIX = "enc:v1:";
const ALGO = "aes-256-gcm";
const KEY_INFO = "legispro-totp-secret-v1";
/** 32 bytes = 256 bits — mesmo piso de entropia que a própria chave AES-256
 * derivada. Um segredo mais curto que isso nunca entrega a força que o
 * algoritmo promete, não importa o que o scrypt faça depois. */
const MIN_KEY_MATERIAL_BYTES = 32;

function getTotpEncryptionKeyMaterial(): string {
  const secret = readSecretFromFileOrEnv({
    fileVar: "TOTP_ENCRYPTION_KEY_FILE",
    valueVar: "TOTP_ENCRYPTION_KEY",
  });
  if (!secret) {
    throw new Error(
      "TOTP_ENCRYPTION_KEY não configurado. Defina TOTP_ENCRYPTION_KEY_FILE (preferível) ou a variável de ambiente TOTP_ENCRYPTION_KEY com um valor forte (32+ bytes aleatórios) e reinicie o servidor. Dedicado e independente de JWT_SECRET — nunca reaproveitar o segredo de sessão para isto (ver comentário no topo deste arquivo).",
    );
  }
  // `.length` de uma string JS conta unidades UTF-16, não bytes — um
  // segredo com acento/emoji poderia parecer "32 caracteres" e na verdade
  // ter menos de 32 bytes reais. `Buffer.byteLength` mede o que de fato
  // entra no scrypt como material de chave.
  const byteLength = Buffer.byteLength(secret, "utf8");
  if (byteLength < MIN_KEY_MATERIAL_BYTES) {
    // Nunca inclui `secret`/`byteLength` real na mensagem além da contagem
    // mínima exigida — o valor em si não deve aparecer em log/stack trace.
    throw new Error(
      `TOTP_ENCRYPTION_KEY fraco demais: exige pelo menos ${MIN_KEY_MATERIAL_BYTES} bytes de material (ex.: "openssl rand -base64 32"). Recebido um valor mais curto que o piso de segurança — recusado antes de derivar qualquer chave.`,
    );
  }
  return secret;
}

function deriveKey(): Buffer {
  return crypto.scryptSync(getTotpEncryptionKeyMaterial(), KEY_INFO, 32);
}

export function encryptTotpSecret(plain: string): string {
  const key = deriveKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plain, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return (
    PREFIX +
    [iv, authTag, ciphertext].map((b) => b.toString("base64")).join(":")
  );
}

export function decryptTotpSecret(stored: string): string {
  if (!stored.startsWith(PREFIX)) {
    throw new Error(
      "Segredo TOTP em formato inesperado (não começa com enc:v1:) — recusado por segurança, nunca tratado como texto puro.",
    );
  }
  const [ivB64, tagB64, dataB64] = stored.slice(PREFIX.length).split(":");
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error("Segredo TOTP corrompido (partes ausentes).");
  }
  const key = deriveKey();
  const decipher = crypto.createDecipheriv(
    ALGO,
    key,
    Buffer.from(ivB64, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]);
  return plain.toString("utf8");
}
