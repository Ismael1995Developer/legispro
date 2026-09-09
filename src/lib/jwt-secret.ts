import { readSecretFromFileOrEnv } from "@/lib/secrets";

/**
 * Segredo único usado para assinar/verificar o JWT de sessão (`auth.ts`), o
 * "state" do OAuth do Google (`integracoes/google.ts`) e para derivar a
 * chave de criptografia dos segredos do Google em repouso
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
