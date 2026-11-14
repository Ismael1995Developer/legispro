import { beforeEach, describe, expect, it, vi } from "vitest";

type Read = { events: { id: string }[]; complete: boolean };
const readUpcoming = vi.hoisted(() =>
  vi.fn(
    async (_tenantId: string): Promise<Read> => ({
      events: [],
      complete: true,
    }),
  ),
);
const agendaFindMany = vi.hoisted(() =>
  vi.fn(async (_args: unknown) => [] as unknown[]),
);
const updateMany = vi.hoisted(() =>
  vi.fn(async (_args: unknown) => ({ count: 0 })),
);

vi.mock("@/lib/integracoes/google", () => ({
  readUpcomingGoogleEvents: readUpcoming,
  getGoogleStatus: vi.fn(async () => ({ calendarId: "primary" })),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    agendaEvent: { findMany: agendaFindMany, updateMany },
    deadline: { findMany: vi.fn(async () => []) },
    hearing: { findMany: vi.fn(async () => []) },
    booking: { findMany: vi.fn(async () => []) },
  },
}));
vi.mock("./reminder-repository", () => ({
  cancelReminders: vi.fn(async () => undefined),
}));

import {
  isExternalGoogleEvent,
  pullGoogleShadows,
  refreshGoogleShadowsIfStale,
  resetGooglePullState,
} from "./google-pull";

describe("refreshGoogleShadowsIfStale (por escritório)", () => {
  beforeEach(() => {
    resetGooglePullState();
    readUpcoming.mockClear();
    agendaFindMany.mockClear();
    updateMany.mockClear();
  });

  it("lê o Google uma vez por escritório e respeita o intervalo mínimo", async () => {
    await refreshGoogleShadowsIfStale("t1", { maxAgeMs: 60_000 });
    await refreshGoogleShadowsIfStale("t1", { maxAgeMs: 60_000 });
    // Outro escritório tem a própria leitura.
    await refreshGoogleShadowsIfStale("t2", { maxAgeMs: 60_000 });
    expect(readUpcoming.mock.calls.map((c) => c[0])).toEqual(["t1", "t2"]);
  });

  it("chamadas simultâneas do mesmo escritório compartilham a leitura", async () => {
    await Promise.all([
      refreshGoogleShadowsIfStale("t1"),
      refreshGoogleShadowsIfStale("t1"),
    ]);
    expect(readUpcoming).toHaveBeenCalledTimes(1);
  });

  it("não segura quem chamou quando o Google demora", async () => {
    readUpcoming.mockImplementationOnce(
      () =>
        new Promise((r) =>
          setTimeout(() => r({ events: [], complete: true }), 200),
        ),
    );
    const finished = await refreshGoogleShadowsIfStale("t1", { timeoutMs: 10 });
    expect(finished).toBe(false);
  });
});

describe("pullGoogleShadows", () => {
  beforeEach(() => {
    resetGooglePullState();
    agendaFindMany.mockReset();
    updateMany.mockClear();
  });

  it("só lê sombras do escritório e retira a que foi apagada no Google", async () => {
    const now = new Date("2026-11-13T12:00:00.000Z");
    agendaFindMany.mockResolvedValueOnce([
      {
        id: 41,
        googleEventId: "apagado-no-google",
        start: new Date("2026-11-20T12:00:00.000Z"),
        status: "A_FAZER",
      },
    ]);
    readUpcoming.mockResolvedValueOnce({ events: [], complete: true });

    const result = await pullGoogleShadows("t1", now);

    expect(agendaFindMany.mock.calls[0]![0]).toMatchObject({
      where: { tenantId: "t1", origin: "GOOGLE" },
    });
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: [41] }, tenantId: "t1", origin: "GOOGLE" },
      }),
    );
    expect(result.untouchedShadows).toEqual([]);
  });

  it("leitura incompleta do Google não retira nada", async () => {
    agendaFindMany.mockResolvedValueOnce([
      {
        id: 42,
        googleEventId: "x",
        start: new Date("2099-01-01T00:00:00.000Z"),
        status: "A_FAZER",
      },
    ]);
    readUpcoming.mockResolvedValueOnce({ events: [], complete: false });
    const result = await pullGoogleShadows("t1");
    expect(updateMany).not.toHaveBeenCalled();
    expect(result.untouchedShadows).toHaveLength(1);
  });
});

describe("isExternalGoogleEvent (Feature-031.5)", () => {
  const owned = new Set(["ja-no-banco"]);

  it("evento de terceiro (sem marca, id desconhecido) é externo", () => {
    expect(isExternalGoogleEvent({ id: "x1" }, owned)).toBe(true);
  });

  it("evento cujo id está no banco não é externo", () => {
    expect(isExternalGoogleEvent({ id: "ja-no-banco" }, owned)).toBe(false);
  });

  it("evento publicado pelo LegisPro e já excluído aqui (id fora do banco) NÃO volta como externo", () => {
    expect(
      isExternalGoogleEvent({ id: "orfao", createdByLegispro: true }, owned),
    ).toBe(false);
  });
});
