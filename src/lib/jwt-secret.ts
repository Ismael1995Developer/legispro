import { createHmac } from "node:crypto";
import { readSecretFromFileOrEnv } from "@/lib/secrets";

/**
 * SEC-002 (docs/reliability/SECURITY.md) — chave própria de cada finalidade,
 * derivada do mesmo segredo: HMAC-SHA256(JWT_SECRET, "legispro:key:v1:<fim>").
 * Um token assinado com a chave de uma finalidade nunca verifica com a de
 * outra, então o "state" do OAuth não serve como sessão, nem o contrário.
 * Rotacionar JWT_SECRET troca todas as chaves derivadas juntas.
 */
export type JwtKeyPurpose = "google_oauth_state";

export function getPurposeKey(purpose: JwtKeyPurpose): string {
  return createHmac("sha256", getJwtSecret())
    .update(`legispro:key:v1:${purpose}`)
    .digest("base64url");
}

/**
 * Segredo usado para assinar/verificar o JWT de sessão (`auth/session-token.ts`)
 * e de onde derivam a chave do "state" do OAuth do Google (`getPurposeKey`,
 * SEC-002) e a chave de criptografia dos segredos do Google em repouso
 * (`integracoes/crypto.ts`).
 *
 * Sem fallback: um valor hardcoded aqui permitiria a qualquer um que leia o
 * código-fonte forjar uma sessão/token válido (BUG-001/BUG-002). A validação
 * de boot fica em `instrumentation.ts` (falha ao subir o servidor); esta
 * função falha também se for chamada antes disso ou fora do boot normal —
 * nunca há um valor "de desenvolvimento" implícito.
 *
 * Fase 1.3B (SECURITY-2) — `JWT_SECRET_FILE` é preferido no runtime isolado
 * do LegisPro (o valor de um arquivo não aparece em `docker inspect`/`ps`,
 * ao contrário de uma env var); `JWT_SECRET` continua funcionando como
 * fallback direto (dev local, testes, ambientes sem secret files). Se o
 * arquivo foi informado mas não pôde ser lido, falha — nunca cai
 * silenciosamente para `JWT_SECRET` (mascararia um erro de configuração).
 */
export function getJwtSecret(): string {
  const secret = readSecretFromFileOrEnv({
    fileVar: "JWT_SECRET_FILE",
    valueVar: "JWT_SECRET",
  });
  if (!secret) {
    throw new Error(
      "JWT_SECRET não configurado. Defina JWT_SECRET_FILE (preferível) ou a variável de ambiente JWT_SECRET com um valor forte (ex.: 32+ bytes aleatórios) e reinicie o servidor.",
    );
  }
  return secret;
}
