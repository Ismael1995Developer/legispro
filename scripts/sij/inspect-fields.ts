/**
 * Teste controlado dos campos reais do SIJ (docs/monitoramento-juridico/
 * SIJ-FIELD-VALIDATION.md). NÃO roda sozinho: exige autorização explícita.
 *
 *   SIJ_FIELD_PROBE_AUTHORIZED=1 SIJ_API_TOKEN=... \
 *   SIJ_PROBE_DATE_FROM=2026-11-01 SIJ_PROBE_DATE_TO=2026-11-07 \
 *   npx tsx scripts/sij/inspect-fields.ts
 *
 * - No máximo 2 chamadas (pageSize 5): consumo mínimo e previsível.
 * - Imprime só a ESTRUTURA: caminho, tipo e quantas vezes apareceu.
 *   Nunca valor, nome, texto, CPF ou número de processo.
 * - Lê a conta da plataforma, que só tem OABs autorizadas. Não aceita OAB,
 *   CNJ ou busca livre: não consulta terceiros.
 */
import { fetchSijCases } from "../../src/lib/sij/client";
import { getPlatformSijConfig } from "../../src/lib/sij/config";

const MAX_CALLS = 2;

function shape(value: unknown, path: string, out: Map<string, Set<string>>) {
  const type = Array.isArray(value)
    ? "array"
    : value === null
      ? "null"
      : typeof value;
  if (!out.has(path)) out.set(path, new Set());
  out.get(path)!.add(type);
  if (Array.isArray(value)) {
    for (const item of value) shape(item, `${path}[]`, out);
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      shape(child, path ? `${path}.${key}` : key, out);
    }
  }
}

async function main() {
  if (process.env.SIJ_FIELD_PROBE_AUTHORIZED !== "1") {
    console.error(
      "Bloqueado: defina SIJ_FIELD_PROBE_AUTHORIZED=1 só com autorização de consumo.",
    );
    process.exit(2);
  }
  const config = getPlatformSijConfig();
  const dateFrom = process.env.SIJ_PROBE_DATE_FROM ?? "";
  const dateTo = process.env.SIJ_PROBE_DATE_TO ?? "";
  if (
    !config ||
    !/^\d{4}-\d{2}-\d{2}$/.test(dateFrom) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(dateTo)
  ) {
    console.error(
      "Faltam SIJ_API_TOKEN e/ou SIJ_PROBE_DATE_FROM/TO (YYYY-MM-DD).",
    );
    process.exit(2);
  }
  let calls = 0;
  const paths = new Map<string, Set<string>>();
  const counts = new Map<string, number>();
  for (let page = 1; page <= MAX_CALLS; page++) {
    const response = await fetchSijCases(
      { dateFrom, dateTo, page, pageSize: 5 },
      config,
      { onAttempt: () => calls++ },
    );
    for (const item of response.cases) {
      const local = new Map<string, Set<string>>();
      shape(item, "", local);
      for (const [path, types] of local) {
        counts.set(path, (counts.get(path) ?? 0) + 1);
        if (!paths.has(path)) paths.set(path, new Set());
        for (const t of types) paths.get(path)!.add(t);
      }
    }
    if (!response.pagination.hasMore || calls >= MAX_CALLS) break;
  }
  console.log(`chamadas HTTP: ${calls}`);
  for (const path of [...paths.keys()].sort()) {
    console.log(
      `${path}\t${[...paths.get(path)!].join("|")}\t${counts.get(path)}`,
    );
  }
}

void main();
