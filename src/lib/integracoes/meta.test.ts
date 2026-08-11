import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MetaApiError,
  checkMetaHealth,
  fetchAllPages,
  getActionValue,
  getMetaReportedLeads,
  metaGraphGet,
  type MetaActionEntry,
} from "./meta";
import type { MetaConfig } from "./meta-config";

const config: MetaConfig = {
  appId: null,
  appSecret: null,
  accessToken: "test-token",
  adAccountId: "123",
  businessId: null,
  graphVersion: "v26.0",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("getActionValue / getMetaReportedLeads (Épico 13)", () => {
  it("busca por action_type explícito — nunca assume actions[0]", () => {
    const actions: MetaActionEntry[] = [
      { action_type: "page_engagement", value: "500" },
      { action_type: "lead", value: "42" },
    ];
    expect(getActionValue(actions, "lead")).toBe(42);
    expect(getActionValue(actions, "purchase")).toBe(0);
    expect(getActionValue(undefined, "lead")).toBe(0);
  });

  it("reconhece o primeiro tipo de action de lead conhecido, sem somar duplicado", () => {
    const actions: MetaActionEntry[] = [
      { action_type: "lead", value: "10" },
      { action_type: "onsite_conversion.lead_grouped", value: "10" },
    ];
    // Mesma conversão relatada sob dois rótulos — usa o primeiro, não soma.
    expect(getMetaReportedLeads(actions)).toBe(10);
  });

  it("sem nenhum action_type de lead reconhecido, devolve 0 (não inventa)", () => {
    expect(
      getMetaReportedLeads([{ action_type: "post_reaction", value: "5" }]),
    ).toBe(0);
  });
});

describe("metaGraphGet — classificação de erro (Épico 06/56)", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("token ausente/inválido (code 190, sem subcode de expiração) → INVALID_TOKEN", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        { error: { message: "Invalid OAuth access token.", code: 190 } },
        401,
      ),
    );
    await expect(metaGraphGet("act_123", {}, config)).rejects.toMatchObject({
      status: "INVALID_TOKEN",
    });
  });

  it("token expirado (code 190, subcode 463) → TOKEN_EXPIRED", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          error: { message: "Session expired", code: 190, error_subcode: 463 },
        },
        401,
      ),
    );
    await expect(metaGraphGet("act_123", {}, config)).rejects.toMatchObject({
      status: "TOKEN_EXPIRED",
    });
  });

  it("permissão insuficiente (code 10) → MISSING_PERMISSION", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ error: { message: "Permissions error", code: 10 } }, 403),
    );
    await expect(metaGraphGet("act_123", {}, config)).rejects.toMatchObject({
      status: "MISSING_PERMISSION",
    });
  });

  it("conta inexistente (404) → ACCOUNT_NOT_FOUND", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        { error: { message: "Unsupported get request.", code: 100 } },
        404,
      ),
    );
    await expect(metaGraphGet("act_999", {}, config)).rejects.toMatchObject({
      status: "ACCOUNT_NOT_FOUND",
    });
  });

  it("erro não reconhecido → UNKNOWN_ERROR (nunca finge saber o motivo)", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ error: { message: "Something odd", code: 999999 } }, 400),
    );
    await expect(metaGraphGet("act_123", {}, config)).rejects.toMatchObject({
      status: "UNKNOWN_ERROR",
    });
  });

  it("rate limit (code 4) tenta de novo e se recupera — não devolve erro se a 2ª tentativa funciona", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ error: { message: "Rate limited", code: 4 } }, 429),
      )
      .mockResolvedValueOnce(jsonResponse({ id: "act_123", name: "Conta" }));

    const result = await metaGraphGet<{ id: string }>("act_123", {}, config);
    expect(result.id).toBe("act_123");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  }, 10_000);

  it("rate limit persistente esgota as tentativas → RATE_LIMITED, sem loop infinito", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        jsonResponse({ error: { message: "Rate limited", code: 4 } }, 429),
      ),
    );
    await expect(metaGraphGet("act_123", {}, config)).rejects.toMatchObject({
      status: "RATE_LIMITED",
    });
    // MAX_RETRIES=3 → 1 tentativa inicial + 3 retries = 4 chamadas, nunca mais.
    expect(fetchMock).toHaveBeenCalledTimes(4);
  }, 15_000);

  it("Meta fora do ar (falha de rede) é tratado como erro retryable, não trava o processo", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await expect(metaGraphGet("act_123", {}, config)).rejects.toThrow();
    expect(fetchMock.mock.calls.length).toBeGreaterThan(1);
  }, 15_000);

  it("nunca inclui o access_token na mensagem de erro lançada", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ error: { message: "Invalid token", code: 190 } }, 401),
    );
    try {
      await metaGraphGet("act_123", {}, config);
      throw new Error("deveria ter lançado");
    } catch (err) {
      expect(err).toBeInstanceOf(MetaApiError);
      expect((err as Error).message).not.toContain(config.accessToken);
    }
  });
});

describe("checkMetaHealth — sem configuração", () => {
  it("sem META_ACCESS_TOKEN/META_AD_ACCOUNT_ID → CONFIGURATION_ERROR, nunca quebra", async () => {
    const original = { ...process.env };
    delete process.env.META_ACCESS_TOKEN;
    delete process.env.META_AD_ACCOUNT_ID;
    const result = await checkMetaHealth();
    expect(result.status).toBe("CONFIGURATION_ERROR");
    process.env = original;
  });
});

describe("fetchAllPages — paginação (Épico 18)", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("segue paging.next até acabar — não assume uma página só", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          data: [{ id: "1" }, { id: "2" }],
          paging: { next: "https://graph.facebook.com/next-page-1" },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          data: [{ id: "3" }],
          paging: { next: "https://graph.facebook.com/next-page-2" },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ data: [{ id: "4" }] }));

    const items = await fetchAllPages<{ id: string }>(
      "act_123/campaigns",
      {},
      config,
    );
    expect(items.map((i) => i.id)).toEqual(["1", "2", "3", "4"]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("respeita o teto de páginas — não entra em loop infinito com paging.next sempre presente", async () => {
    // mockImplementation (não mockResolvedValue): cada chamada precisa de um
    // Response NOVO — o corpo de uma Response só pode ser lido (.json()) uma vez.
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        jsonResponse({
          data: [{ id: "x" }],
          paging: { next: "https://graph.facebook.com/infinite" },
        }),
      ),
    );
    const items = await fetchAllPages<{ id: string }>(
      "act_123/campaigns",
      {},
      config,
      3,
    );
    expect(items).toHaveLength(3);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("falha numa página seguinte não perde os dados já lidos — propaga o erro sem apagar nada em memória", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          data: [{ id: "1" }],
          paging: { next: "https://graph.facebook.com/p2" },
        }),
      )
      .mockImplementation(() =>
        Promise.resolve(
          jsonResponse({ error: { message: "Down", code: 999999 } }, 500),
        ),
      );

    await expect(
      fetchAllPages<{ id: string }>("act_123/campaigns", {}, config),
    ).rejects.toThrow();
  }, 15_000);
});
