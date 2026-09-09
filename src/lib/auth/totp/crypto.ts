/**
 * Criptografia em repouso do segredo TOTP (OSS-A7 — fundação de 2FA).
 * AES-256-GCM, chave de 32 bytes lida diretamente de um segredo
 * **dedicado**, `TOTP_ENCRYPTION_KEY` — não mais derivada de `JWT_SECRET`.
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
 * independente dos outros, e comprometer um não expõe os demais. Custo
 * aceito: uma env var nova — mas TOTP ainda está desativado por padrão
 * (`feature-flag.ts`) e sem nenhum dado real cifrado em produção, então
 * este é exatamente o momento de pagar esse custo, antes de existir
 * qualquer segredo real para migrar. Mesmo padrão de leitura de segredo
 * (arquivo preferido, env como fallback) já usado por `getJwtSecret()` —
 * ver `src/lib/secrets.ts`.
 *
 * Revisão de review (Codex, PR #9) — P2 corrigido: a validação original
 * exigia só `Buffer.byteLength(secret, "utf8") >= 32`, ou seja, contagem de
 * BYTES, não de ENTROPIA. `"á".repeat(16)` ocupa exatamente 32 bytes em
 * UTF-8 mas tem entropia real de poucos bits (é um único caractere
 * repetido) — passava na checagem antiga. `scryptSync` não fabrica entropia
 * que não existe na entrada: alimentado com um segredo previsível, produz
 * uma chave derivada igualmente previsível, por mais CPU que gaste no
 * processo. Corrigido trocando toda a política de validação:
 *
 *   1. `TOTP_ENCRYPTION_KEY` deixa de ser "uma string longa o bastante" e
 *      passa a ser, estritamente, **32 bytes aleatórios codificados em
 *      Base64 canônico** — o formato de `openssl rand -base64 32`, não uma
 *      senha/frase humana.
 *   2. A validação decodifica e RECODIFICA o valor, comparando com o
 *      original (`decodeCanonicalBase64Key` abaixo) — `Buffer.from(x,
 *      "base64")` do Node é permissivo (ignora caractere fora do alfabeto,
 *      tolera padding incorreto, aceita mais de uma representação textual
 *      para o mesmo valor decodificado — ex.: `"AB=="` e `"AA=="`
 *      decodificam para o mesmo byte, só `"AA=="` é a forma canônica com
 *      bits de padding zerados). O round-trip pega exatamente esse tipo de
 *      entrada malformada que uma checagem de tamanho sozinha deixaria
 *      passar.
 *   3. `scryptSync` foi **removido** deste caminho: já que a entrada agora É
 *      genuinamente 32 bytes aleatórios (não mais texto de comprimento
 *      variável precisando ser normalizado/esticado em uma chave), os 32
 *      bytes decodificados são usados diretamente como chave AES-256-GCM —
 *      não existe segredo TOTP real cifrado em produção ainda (2FA nunca
 *      foi ativado), então não há ciphertext antigo a preservar por essa
 *      mudança.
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
 * `getTotpEncryptionKey()` só é chamada quando uma função deste módulo é
 * de fato invocada — não é validada no boot (`instrumentation.ts`) como
 * `JWT_SECRET` é. TOTP continua desativado por padrão; exigir esta env var
 * no boot de TODO deploy (inclusive produção, hoje sem 2FA) quebraria o
 * boot sem necessidade — fica exigida só quando/se TOTP for de fato usado.
 */
import crypto from "crypto";
import { readSecretFromFileOrEnv } from "@/lib/secrets";

const PREFIX = "enc:v1:";
const ALGO = "aes-256-gcm";
/** AES-256 exige exatamente 32 bytes de chave — não "pelo menos". */
const KEY_BYTES = 32;
/** Só o alfabeto Base64 padrão (RFC 4648 §4, com `+`/`/`) e 0-2 `=` de
 * padding — o mesmo formato que `Buffer.toString("base64")`/`openssl
 * rand -base64` produzem. Rejeita de cara qualquer coisa com espaço,
 * acentuação, ou caractere fora do alfabeto — antes mesmo de tentar
 * decodificar (defesa em profundidade: o round-trip abaixo já pegaria
 * isso também, mas falhar no charset primeiro dá um erro mais direto). */
const BASE64_SHAPE = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * Decodifica `value` só se for a representação Base64 CANÔNICA de
 * exatamente 32 bytes — nunca "algo que decodifica para 32 bytes de
 * algum jeito". Retorna `null` para qualquer entrada que não sirva
 * (nunca lança) — quem chama decide a mensagem de erro.
 */
function decodeCanonicalBase64Key(value: string): Buffer | null {
  if (!BASE64_SHAPE.test(value)) return null;
  let decoded: Buffer;
  try {
    decoded = Buffer.from(value, "base64");
  } catch {
    return null;
  }
  // Round-trip: a forma canônica de um valor decodificado é única. Se
  // recodificar não devolve exatamente o que foi lido, a entrada tinha
  // padding/bits não-canônicos (ex.: "AB==" em vez de "AA==") — Node
  // teria decodificado silenciosamente do mesmo jeito, então só o
  // round-trip pega essa classe de entrada malformada.
  if (decoded.toString("base64") !== value) return null;
  if (decoded.length !== KEY_BYTES) return null;
  return decoded;
}

function getTotpEncryptionKey(): Buffer {
  const raw = readSecretFromFileOrEnv({
    fileVar: "TOTP_ENCRYPTION_KEY_FILE",
    valueVar: "TOTP_ENCRYPTION_KEY",
  });
  if (!raw) {
    throw new Error(
      "TOTP_ENCRYPTION_KEY não configurado. Defina TOTP_ENCRYPTION_KEY_FILE (preferível) ou a variável de ambiente TOTP_ENCRYPTION_KEY — 32 bytes aleatórios em Base64 (ex.: `openssl rand -base64 32`), nunca uma senha — e reinicie o servidor. Dedicado e independente de JWT_SECRET (ver comentário no topo deste arquivo).",
    );
  }
  // Só remove espaço em branco NAS BORDAS (ex.: newline final que `cat
  // secret_file`/heredoc costuma deixar) — nunca espaço interno, que já
  // reprovaria BASE64_SHAPE de qualquer forma.
  const trimmed = raw.trim();
  const key = decodeCanonicalBase64Key(trimmed);
  if (!key) {
    // Nunca inclui `raw`/`trimmed` na mensagem — só o formato exigido.
    throw new Error(
      "TOTP_ENCRYPTION_KEY inválido: precisa ser exatamente 32 bytes aleatórios codificados em Base64 canônico (ex.: `openssl rand -base64 32`). Não é uma senha/frase — texto arbitrário, mesmo longo ou com aparência de Base64, é recusado se não decodificar para exatamente 32 bytes na forma canônica.",
    );
  }
  return key;
}

export function encryptTotpSecret(plain: string): string {
  const key = getTotpEncryptionKey();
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
  const key = getTotpEncryptionKey();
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
