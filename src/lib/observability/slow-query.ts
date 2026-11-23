/**
 * Consulta lenta (Feature-046.6) — a parte pura: limiar, controle de
 * repetição e o que pode ir para o log.
 *
 * Só vai a tabela + operação e o tempo. Nunca o SQL completo nem os
 * parâmetros: o banco guarda dado de cliente de escritório de advocacia.
 * Cada tabela+operação avisa no máximo uma vez por minuto.
 */

export const SLOW_QUERY_MS = 1_000;
export const SLOW_REPORT_WINDOW_MS = 60_000;

const lastReport = new Map<string, number>();

export function shouldReportSlow(
  key: string,
  now: number = Date.now(),
): boolean {
  const last = lastReport.get(key);
  if (last !== undefined && now - last < SLOW_REPORT_WINDOW_MS) return false;
  lastReport.set(key, now);
  if (lastReport.size > 500) {
    for (const [k, t] of lastReport) {
      if (now - t >= SLOW_REPORT_WINDOW_MS) lastReport.delete(k);
    }
  }
  return true;
}

/** Só para teste. */
export function resetSlowReports(): void {
  lastReport.clear();
}

/** Tabela e operação de um SQL do Prisma, sem nada do conteúdo. */
export function sqlTarget(query: string): string {
  const op = /^\s*(SELECT|INSERT|UPDATE|DELETE|WITH|BEGIN|COMMIT)\b/i.exec(
    query,
  )?.[1];
  const table = /(?:FROM|INTO|UPDATE)\s+(?:"\w+"\.)?"(\w+)"/i.exec(query)?.[1];
  return `${(op ?? "SQL").toUpperCase()} ${table ?? "?"}`;
}
