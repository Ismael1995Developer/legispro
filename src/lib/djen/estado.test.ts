/**
 * Feature-074.8: estado da consulta ao DJEN. Nenhuma chamada real: o fetch é
 * injetado e as OABs são fictícias.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  tenant: {
    findUnique: vi.fn(async () => ({
      entitlements: { limits: { djenOabs: 3 } },
    })),
  },
  monitoredOab: {
    findMany: vi.fn(async () => [] as Array<Record<string, unknown>>),
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/integracoes/settings", () => ({
  getSettings: vi.fn(async () => ({})),
}));

import {
  type DjenOabOutcome,
  fetchPublicacoesComEstado,
  resetDjenMemoryForTests,
  summarizeDjen,
} from "./client";

const OABS = [
  { uf: "RS", number: "1", djenEnabled: true },
  { uf: "SC", number: "2", djenEnabled: true },
];

function item(id: number, extra: Record<string, unknown> = {}) {
  return {
    id,
    data_disponibilizacao: `2026-12-${String(10 + (id % 5)).padStart(2, "0")}`,
    datadisponibilizacao: "10/12/2026",
    siglaTribunal: "TJRS",
    tipoComunicacao: "Intimação",
    nomeOrgao: "Vara Cível de Exemplo",
    numeroprocessocommascara: "0000001-15.2026.8.21.0001",
    texto: "Intime-se a parte autora.",
    link: "https://comunica.pje.jus.br/exemplo",
    ...extra,
  };
}

function json(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
    ...init,
  });
}

/** Responde por OAB (pelo número na URL). */
function fetcherBy(map: Record<string, () => Response | Promise<Response>>) {
  return vi.fn(async (url: string | URL | Request) => {
    const numero = new URL(String(url)).searchParams.get("numeroOab") ?? "";
    const handler = map[numero];
    if (!handler) throw new Error(`chamada inesperada: ${numero}`);
    return handler();
  }) as unknown as typeof fetch;
}

beforeEach(() => {
  resetDjenMemoryForTests();
  prismaMock.monitoredOab.findMany.mockReset().mockResolvedValue(OABS);
});

describe("summarizeDjen", () => {
  const ok = (n: number, total: number | null = n): DjenOabOutcome => ({
    kind: "ok",
    items: Array.from({ length: n }, (_, i) => ({ id: i }) as never),
    total,
    pageSize: 15,
  });
  it("classifica cada caso", () => {
    expect(summarizeDjen([])).toBe("sem_configuracao");
    expect(summarizeDjen([ok(0), ok(0)])).toBe("sem_resultados");
    expect(summarizeDjen([ok(3), ok(0)])).toBe("atualizado");
    expect(summarizeDjen([ok(15, 40)])).toBe("parcial");
    // Sem total informado, página cheia = pode haver mais.
    expect(summarizeDjen([ok(15, null)])).toBe("parcial");
    expect(summarizeDjen([ok(3), { kind: "erro" }])).toBe("parcial");
    expect(summarizeDjen([{ kind: "erro" }, { kind: "erro" }])).toBe(
      "indisponivel",
    );
    expect(
      summarizeDjen([{ kind: "limite", retryAfterMs: 1000 }, { kind: "erro" }]),
    ).toBe("limite");
  });
});

describe("fetchPublicacoesComEstado", () => {
  it("sem OAB: sem_configuracao e nenhuma chamada", async () => {
    prismaMock.monitoredOab.findMany.mockResolvedValue([]);
    const fetcher = vi.fn() as unknown as typeof fetch;
    const r = await fetchPublicacoesComEstado("t1", 15, fetcher);
    expect(r.estado.status).toBe("sem_configuracao");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("zero legítimo é sem_resultados, não falha", async () => {
    const r = await fetchPublicacoesComEstado(
      "t1",
      15,
      fetcherBy({
        "1": () => json({ count: 0, items: [] }),
        "2": () => json({ count: 0, items: [] }),
      }),
    );
    expect(r.estado.status).toBe("sem_resultados");
    expect(r.estado.ultimaConsultaOk).not.toBeNull();
  });

  it("mais de 15 publicações: uma página só, cobertura parcial", async () => {
    const page = Array.from({ length: 15 }, (_, i) => item(i + 1));
    const fetcher = fetcherBy({
      "1": () => json({ count: 23, items: page }),
      "2": () => json({ count: 0, items: [] }),
    });
    const r = await fetchPublicacoesComEstado("t1", 15, fetcher);
    expect(r.estado.status).toBe("parcial");
    expect(r.publicacoes).toHaveLength(15);
    // Paginação limitada: só a página 1, uma vez por OAB.
    expect(fetcher).toHaveBeenCalledTimes(2);
    for (const call of vi.mocked(fetcher).mock.calls) {
      expect(String(call[0])).toContain("pagina=1");
    }
  });

  it("comunicação repetida entre OABs aparece uma vez; duas distintas do mesmo processo ficam", async () => {
    const r = await fetchPublicacoesComEstado(
      "t1",
      15,
      fetcherBy({
        "1": () => json({ count: 2, items: [item(10), item(11)] }),
        "2": () => json({ count: 1, items: [item(10)] }),
      }),
    );
    expect(r.publicacoes.map((p) => p.id).sort()).toEqual([10, 11]);
    expect(r.estado.status).toBe("atualizado");
  });

  it("erro HTTP, resposta inválida e indisponibilidade de uma OAB", async () => {
    const r1 = await fetchPublicacoesComEstado(
      "t1",
      15,
      fetcherBy({
        "1": () => json({ count: 1, items: [item(1)] }),
        "2": () => new Response("x", { status: 500 }),
      }),
    );
    expect(r1.estado.status).toBe("parcial");
    expect(r1.publicacoes).toHaveLength(1);

    const r2 = await fetchPublicacoesComEstado(
      "t2",
      15,
      fetcherBy({
        "1": () => json({ resultado: "formato novo" }),
        "2": () => {
          throw new Error("timeout");
        },
      }),
    );
    expect(r2.estado.status).toBe("indisponivel");
    expect(r2.publicacoes).toEqual([]);
  });

  it("falha preserva o último resultado válido e informa a defasagem", async () => {
    let now = Date.parse("2026-12-16T12:00:00Z");
    const clock = () => now;
    await fetchPublicacoesComEstado(
      "t1",
      15,
      fetcherBy({
        "1": () => json({ count: 1, items: [item(1)] }),
        "2": () => json({ count: 0, items: [] }),
      }),
      clock,
    );
    now += 30 * 60_000;
    const r = await fetchPublicacoesComEstado(
      "t1",
      15,
      fetcherBy({
        "1": () => new Response("x", { status: 503 }),
        "2": () => new Response("x", { status: 503 }),
      }),
      clock,
    );
    expect(r.estado.status).toBe("indisponivel");
    expect(r.estado.defasado).toBe(true);
    expect(r.publicacoes.map((p) => p.id)).toEqual([1]);
    expect(r.estado.ultimaConsultaOk).toBe("2026-12-16T12:00:00.000Z");

    // Outro escritório nunca vê a memória deste.
    const other = await fetchPublicacoesComEstado(
      "t-outro",
      15,
      fetcherBy({
        "1": () => new Response("x", { status: 503 }),
        "2": () => new Response("x", { status: 503 }),
      }),
      clock,
    );
    expect(other.publicacoes).toEqual([]);
    expect(other.estado.defasado).toBe(false);
  });

  it("limite (429) respeita a espera pedida e não repete a chamada antes", async () => {
    let now = Date.parse("2026-12-16T12:00:00Z");
    const clock = () => now;
    const fetcher = fetcherBy({
      "1": () =>
        new Response("x", { status: 429, headers: { "Retry-After": "120" } }),
      "2": () =>
        new Response("x", { status: 429, headers: { "Retry-After": "120" } }),
    });
    const r = await fetchPublicacoesComEstado("t1", 15, fetcher, clock);
    expect(r.estado.status).toBe("limite");
    expect(fetcher).toHaveBeenCalledTimes(2);

    now += 60_000;
    const again = await fetchPublicacoesComEstado("t1", 15, fetcher, clock);
    expect(again.estado.status).toBe("limite");
    expect(fetcher).toHaveBeenCalledTimes(2);

    now += 61_000;
    await fetchPublicacoesComEstado("t1", 15, fetcher, clock);
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it("sigilo: o texto não sai e a comunicação vem marcada", async () => {
    const r = await fetchPublicacoesComEstado(
      "t1",
      15,
      fetcherBy({
        "1": () =>
          json({
            count: 1,
            items: [
              item(5, { texto: "Processo em segredo de justiça. Conteúdo." }),
            ],
          }),
        "2": () => json({ count: 0, items: [] }),
      }),
    );
    expect(r.publicacoes[0]).toMatchObject({ restricted: true, text: "" });
  });
});
