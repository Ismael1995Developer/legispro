import { getJwtSecret } from "@/lib/jwt-secret";

/**
 * Hook de boot do Next.js (roda uma vez quando o servidor sobe, antes de
 * aceitar requisições). Duas responsabilidades:
 *
 * 1. Falhar o boot se `JWT_SECRET` estiver ausente (BUG-002) — sem isto, o
 *    servidor sobe e serve tráfego usando um fallback hardcoded e conhecido
 *    para assinar sessão/token, permitindo forjar login/admin. `register()`
 *    lançar aqui impede o servidor de começar a aceitar conexões.
 * 2. Recuperar lotes de importação presos em PROCESSING/VALIDATING porque o
 *    processo caiu no meio do trabalho (deploy do Watchtower, OOM) — sem
 *    isso, um lote assim fica "processando" para sempre, sem ninguém
 *    retomando, e a tela de Histórico nunca mostra um resultado final. Essa
 *    lógica fica em `instrumentation-node.ts`, importado dinamicamente só em
 *    runtime Node — arquivo separado para o bundler não tentar resolver
 *    módulos nativos do Node num contexto sem eles.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    getJwtSecret();
    await import("./instrumentation-node");
  }
}
