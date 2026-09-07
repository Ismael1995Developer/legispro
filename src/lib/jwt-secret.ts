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
 */
export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error(
      "JWT_SECRET não configurado. Defina uma variável de ambiente forte (ex.: 32+ bytes aleatórios) e reinicie o servidor.",
    );
  }
  return secret;
}
