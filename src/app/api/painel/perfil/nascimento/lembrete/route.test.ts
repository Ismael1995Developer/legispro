import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Feature-074: o esquema do corpo roda de verdade (o bug do discriminador
// repetido só aparecia no parse).
const mocks = vi.hoisted(() => ({
  requireAuth: vi.fn(async () => ({ id: 7 })),
  getSupportContext: vi.fn(async () => null),
  due: vi.fn(async () => true),
  reserve: vi.fn(async () => "tok"),
  shown: vi.fn(async () => true),
  answer: vi.fn(async () => ({ outcome: "deferred" })),
}));

vi.mock("@/lib/auth", () => ({
  requireAuth: mocks.requireAuth,
  getSupportContext: mocks.getSupportContext,
}));
vi.mock("@/lib/auth/birth-date-prompt-repository", () => ({
  birthDatePromptDue: mocks.due,
  reserveBirthDatePrompt: mocks.reserve,
  markBirthDatePromptShown: mocks.shown,
  answerBirthDatePrompt: mocks.answer,
}));

import { GET, POST } from "./route";

const post = (body: unknown) =>
  POST(
    new NextRequest("http://localhost/api/painel/perfil/nascimento/lembrete", {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    }),
  );

describe("lembrete da data de nascimento (rota)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("GET só lê", async () => {
    const res = await GET();
    expect(await res.json()).toEqual({ due: true });
    expect(mocks.reserve).not.toHaveBeenCalled();
  });

  it("reservar, exibido e as três respostas passam pelo esquema", async () => {
    expect(await (await post({ op: "reservar" })).json()).toEqual({
      token: "tok",
    });
    expect(await (await post({ op: "exibido", token: "tok" })).json()).toEqual({
      counted: true,
    });
    expect((await post({ op: "responder", acao: "depois" })).status).toBe(200);
    expect((await post({ op: "responder", acao: "recusar" })).status).toBe(200);
    expect(
      (await post({ op: "responder", acao: "salvar", data: "10/05/1990" }))
        .status,
    ).toBe(200);
    expect(mocks.answer).toHaveBeenLastCalledWith(
      { userId: 7, support: false },
      { acao: "salvar", data: "10/05/1990" },
      expect.any(Date),
    );
  });

  it("salvar sem data, data em outra resposta ou op desconhecida: 400", async () => {
    expect((await post({ op: "responder", acao: "salvar" })).status).toBe(400);
    expect(
      (await post({ op: "responder", acao: "depois", data: "10/05/1990" }))
        .status,
    ).toBe(400);
    expect((await post({ op: "apagar" })).status).toBe(400);
    expect(mocks.answer).not.toHaveBeenCalled();
  });
});
