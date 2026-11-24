import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LEGISPRO_META_PIXEL_ID } from "@/lib/landing/meta-consent";
import { sendCapiEvent } from "./meta-capi";
import { sanitizeMetaEventUrl } from "./meta-event-url";

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("sendCapiEvent", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  const originalEnv = { ...process.env };

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    process.env.META_CAPI_ACCESS_TOKEN = "capi-test-token";
    process.env.NEXT_PUBLIC_FB_PIXEL_ID = "123456789";
    delete process.env.META_CAPI_TEST_EVENT_CODE;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  it("sem configuração (token/pixel ausentes), não chama a rede e devolve false", async () => {
    delete process.env.META_CAPI_ACCESS_TOKEN;
    const sent = await sendCapiEvent({
      eventName: "Lead",
      eventId: "lead-1",
      user: { email: "ana@example.com" },
    });
    expect(sent).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sem NENHUM identificador de matching, não chama a rede (evita round-trip previsível)", async () => {
    const sent = await sendCapiEvent({
      eventName: "Lead",
      eventId: "lead-1",
      user: {},
    });
    expect(sent).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("e-mail e telefone SEMPRE saem com hash SHA-256 — nunca em texto puro", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ events_received: 1 }));

    await sendCapiEvent({
      eventName: "Lead",
      eventId: "lead-42",
      user: { email: "Ana.Souza@Example.com ", phone: "(51) 99888-7766" },
    });

    const [, options] = fetchMock.mock.calls[0];
    const body = JSON.parse(options.body as string);
    const userData = body.data[0].user_data;

    expect(userData.em).toBe(sha256("ana.souza@example.com"));
    // Telefone brasileiro de 11 dígitos ganha o código do país (55).
    expect(userData.ph).toBe(sha256("5551998887766"));
    expect(JSON.stringify(body)).not.toContain("ana.souza@example.com");
    expect(JSON.stringify(body)).not.toContain("998887766");
  });

  it("nome vira first/last name hasheados separadamente", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ events_received: 1 }));
    await sendCapiEvent({
      eventName: "Lead",
      eventId: "lead-1",
      user: { name: "Ana Maria Souza" },
    });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    const userData = body.data[0].user_data;
    expect(userData.fn).toBe(sha256("ana"));
    expect(userData.ln).toBe(sha256("maria souza"));
  });

  it("inclui fbc/fbp sem hash (não são PII, são identificadores de clique/browser)", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ events_received: 1 }));
    await sendCapiEvent({
      eventName: "Lead",
      eventId: "lead-1",
      user: { email: "a@b.com", fbc: "fb.1.123.abc", fbp: "fb.1.456.def" },
    });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.data[0].user_data.fbc).toBe("fb.1.123.abc");
    expect(body.data[0].user_data.fbp).toBe("fb.1.456.def");
  });

  it("inclui test_event_code quando configurado (Test Events do Gerenciador)", async () => {
    process.env.META_CAPI_TEST_EVENT_CODE = "TEST12345";
    fetchMock.mockResolvedValue(jsonResponse({ events_received: 1 }));
    await sendCapiEvent({
      eventName: "Lead",
      eventId: "lead-1",
      user: { email: "a@b.com" },
    });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.test_event_code).toBe("TEST12345");
  });

  it("sem test_event_code configurado, o campo não aparece no payload", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ events_received: 1 }));
    await sendCapiEvent({
      eventName: "Lead",
      eventId: "lead-1",
      user: { email: "a@b.com" },
    });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body).not.toHaveProperty("test_event_code");
  });

  it("erro da Meta (payload malformado, permissão, etc.) devolve false, nunca lança", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ error: { message: "Invalid parameter", code: 100 } }, 400),
    );
    await expect(
      sendCapiEvent({
        eventName: "Lead",
        eventId: "lead-1",
        user: { email: "a@b.com" },
      }),
    ).resolves.toBe(false);
  });

  it("falha de rede devolve false, nunca lança (fire-and-forget)", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await expect(
      sendCapiEvent({
        eventName: "Lead",
        eventId: "lead-1",
        user: { email: "a@b.com" },
      }),
    ).resolves.toBe(false);
  });

  it("não envia lead do CRM para o dataset da landing", async () => {
    process.env.NEXT_PUBLIC_FB_PIXEL_ID = LEGISPRO_META_PIXEL_ID;
    const sent = await sendCapiEvent({
      eventName: "Lead",
      eventId: "lead-1",
      user: { email: "a@b.com" },
    });
    expect(sent).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("omite URL de painel e tira CPF, e-mail e token da query", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ events_received: 1 }));
    await sendCapiEvent({
      eventName: "Lead",
      eventId: "lead-1",
      eventSourceUrl:
        "https://escritorio.test/contato?utm_source=meta&utm_content=escritorios&cpf=529.982.247-25&email=ana@example.com&token=segredo-longo",
      user: { email: "a@b.com" },
    });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.data[0].event_source_url).toBe(
      "https://escritorio.test/contato?utm_source=meta&utm_content=escritorios",
    );
    expect(body.data[0].event_source_url).not.toMatch(
      /cpf|email|token|529|ana@|segredo/,
    );

    fetchMock.mockClear();
    fetchMock.mockResolvedValue(jsonResponse({ events_received: 1 }));
    await sendCapiEvent({
      eventName: "Schedule",
      eventId: "lead-converted-1",
      eventSourceUrl: "https://legispro.test/painel/processos/10?token=abc",
      user: { email: "a@b.com" },
    });
    const blocked = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(blocked.data[0]).not.toHaveProperty("event_source_url");
    expect(JSON.stringify(blocked)).not.toContain("/painel");
    expect(
      sanitizeMetaEventUrl("https://escritorio.test/documentos/peticao.pdf"),
    ).toBeUndefined();
    expect(fetchMock.mock.calls[0][0]).toContain("/123456789/events");
    expect(fetchMock.mock.calls[0][0]).not.toContain(LEGISPRO_META_PIXEL_ID);
  });

  it("nunca inclui o access_token no corpo da requisição (só na query string da URL)", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ events_received: 1 }));
    await sendCapiEvent({
      eventName: "Lead",
      eventId: "lead-1",
      user: { email: "a@b.com" },
    });
    const body = fetchMock.mock.calls[0][1].body as string;
    expect(body).not.toContain("capi-test-token");
  });
});
