import { afterEach, describe, expect, it, vi } from "vitest";

const clientMock = vi.hoisted(() => ({ fetchSijCases: vi.fn() }));
vi.mock("./client", async (orig) => ({
  ...(await orig<typeof import("./client")>()),
  fetchSijCases: clientMock.fetchSijCases,
}));

import { SijApiError } from "./client";
import { checkSijStatus } from "./status";

const NOW = new Date("2032-01-10T12:00:00.000Z");

afterEach(() => {
  vi.unstubAllEnvs();
  clientMock.fetchSijCases.mockReset();
});

describe("status do SIJ (tela do master)", () => {
  it("sem token: não configurado e nenhuma chamada", async () => {
    vi.stubEnv("SIJ_API_TOKEN", "");
    expect(await checkSijStatus(NOW)).toEqual({
      configured: false,
      check: "not_configured",
    });
    expect(clientMock.fetchSijCases).not.toHaveBeenCalled();
  });

  it("token aceito: ok com o total do dia, consulta mínima", async () => {
    vi.stubEnv("SIJ_API_TOKEN", "tok");
    clientMock.fetchSijCases.mockResolvedValue({
      cases: [{}],
      pagination: { total: 6 },
    });
    expect(await checkSijStatus(NOW)).toEqual({
      configured: true,
      check: "ok",
      checkedAt: NOW.toISOString(),
      sampleTotal: 6,
    });
    expect(clientMock.fetchSijCases.mock.calls[0]![0]).toMatchObject({
      dateFrom: "2032-01-08",
      dateTo: "2032-01-08",
      pageSize: 1,
    });
  });

  it("token recusado vira 'auth'; outros erros viram o código certo", async () => {
    vi.stubEnv("SIJ_API_TOKEN", "tok");
    clientMock.fetchSijCases.mockRejectedValueOnce(
      new SijApiError("x", "AUTH"),
    );
    expect((await checkSijStatus(NOW)).check).toBe("auth");
    clientMock.fetchSijCases.mockRejectedValueOnce(new Error("rede"));
    expect((await checkSijStatus(NOW)).check).toBe("upstream");
  });
});
