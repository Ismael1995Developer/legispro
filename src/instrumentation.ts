/**
 * Hook de boot do Next.js (roda uma vez quando o servidor sobe, antes de
 * aceitar requisições). Duas responsabilidades:
 *
 * 1. Falhar o boot se `JWT_SECRET`/`JWT_SECRET_FILE` estiver ausente
 *    (BUG-002) — sem isto, o servidor sobe e serve tráfego usando um
 *    fallback hardcoded e conhecido para assinar sessão/token, permitindo
 *    forjar login/admin. `register()` lançar aqui impede o servidor de
 *    começar a aceitar conexões.
 * 2. Recuperar lotes de importação presos em PROCESSING/VALIDATING porque o
 *    processo caiu no meio do trabalho (deploy do Watchtower, OOM) — sem
 *    isso, um lote assim fica "processando" para sempre, sem ninguém
 *    retomando, e a tela de Histórico nunca mostra um resultado final. Essa
 *    lógica fica em `instrumentation-node.ts`, importado dinamicamente só em
 *    runtime Node — arquivo separado para o bundler não tentar resolver
 *    módulos nativos do Node num contexto sem eles.
 *
 * `getJwtSecret` (Fase 1.3B) passou a ler `JWT_SECRET_FILE` via `node:fs`
 * (`src/lib/secrets.ts`) — por isso também precisa ser importado
 * DINAMICAMENTE aqui dentro do `if`, nunca no topo do arquivo: um `import`
 * estático faria o Next tentar empacotar `node:fs` na variante Edge deste
 * mesmo arquivo (falha de build), mesmo que o código só rode em runtime
 * Node. Mesmo motivo/padrão de `instrumentation-node.ts` logo abaixo.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getJwtSecret } = await import("@/lib/jwt-secret");
    getJwtSecret();
    await import("./instrumentation-node");
  }
}
