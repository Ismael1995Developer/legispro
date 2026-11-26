/**
 * Amostra das rotas do dashboard na última janela. Presença não entra:
 * o pulso de 60 s é rápido e esconderia a lentidão da tela.
 * Menos de 20 amostras não vira percentil — o cartão mostra "sem amostra".
 */

const WINDOW_MS = 60_000;
const MIN_SAMPLES = 20;

interface CallSample {
  at: number;
  ms: number;
  failed: boolean;
}

const calls: CallSample[] = [];

export interface TrafficSnapshot {
  rps: number;
  errorRatio: number;
  p95Ms: number;
  p99Ms: number;
  samples: number;
}

export function recordApiCall(
  ms: number,
  failed: boolean,
  now: number = Date.now(),
): void {
  calls.push({
    at: now,
    ms: Number.isFinite(ms) ? Math.max(0, ms) : 0,
    failed,
  });
  const cut = now - WINDOW_MS;
  while (calls.length > 0 && calls[0].at < cut) calls.shift();
}

function percentile(sorted: number[], p: number): number {
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(p * sorted.length) - 1),
  );
  return sorted[index] ?? 0;
}

export function trafficSnapshot(
  now: number = Date.now(),
): TrafficSnapshot | null {
  const cut = now - WINDOW_MS;
  const recent = calls.filter((call) => call.at >= cut);
  if (recent.length < MIN_SAMPLES) return null;
  const sorted = recent.map((call) => call.ms).sort((a, b) => a - b);
  const failed = recent.filter((call) => call.failed).length;
  return {
    rps: recent.length / (WINDOW_MS / 1000),
    errorRatio: failed / recent.length,
    p95Ms: percentile(sorted, 0.95),
    p99Ms: percentile(sorted, 0.99),
    samples: recent.length,
  };
}

/** Só testes. */
export function resetTrafficForTests(): void {
  calls.length = 0;
}

type Handler = () => Promise<Response>;

/** Mede a rota. Status 500 ou exceção conta como falha. 4xx não. */
export async function observeHandler(run: Handler): Promise<Response> {
  const start = performance.now();
  try {
    const response = await run();
    recordApiCall(performance.now() - start, response.status >= 500);
    return response;
  } catch (error) {
    recordApiCall(performance.now() - start, true);
    throw error;
  }
}
