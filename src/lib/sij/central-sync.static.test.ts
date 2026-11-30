/**
 * Bloco A1 — a área de preparação da ingestão central (`SijInboxItem`,
 * `SijIngestRun`, `SijIngestCheckpoint`) é da PLATAFORMA. Nenhuma rota de
 * escritório (`/api/painel`) nem página do painel pode lê-la diretamente.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fetchSijCases } from "./client";

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? filesUnder(full) : [full];
  });
}

const FORBIDDEN = /sijInboxItem|sijIngestRun|sijIngestCheckpoint|SijInboxItem/;

describe("isolamento da área de preparação do SIJ", () => {
  it("nenhum arquivo de /api/painel, do painel ou dos componentes acessa as tabelas da ingestão", () => {
    const roots = ["src/app/api/painel", "src/app/painel", "src/components"];
    const offenders = roots
      .flatMap((root) => filesUnder(root))
      .filter((file) => /\.(ts|tsx)$/.test(file))
      .filter((file) => FORBIDDEN.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });
});

describe("medição de consumo do cliente do SIJ", () => {
  it("conta cada requisição HTTP, retentativas incluídas", async () => {
    let attempts = 0;
    let calls = 0;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      calls++;
      if (calls < 3) return new Response("", { status: 503 });
      return new Response(
        JSON.stringify({
          pagination: { page: 1, pageSize: 10, total: 0, hasMore: false },
          cases: [],
        }),
        { status: 200 },
      );
    }) as typeof fetch;
    try {
      await fetchSijCases(
        { dateFrom: "2026-11-01", dateTo: "2026-11-02" },
        { token: "t", baseUrl: "https://sij.exemplo.test" },
        { retryBaseMs: 0, onAttempt: () => attempts++ },
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
    expect(calls).toBe(3);
    expect(attempts).toBe(3);
  });
});
