import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { LoginHumanCheck, sendLoginRequest } from "./login-human-check";

/**
 * Turnstile no login do painel: token de uso único. Depois de uma resposta
 * que não seja sucesso, o widget é resetado e o envio seguinte leva o token
 * novo, nunca o anterior. Tokens fictícios; nenhuma chave real.
 */

function widget(check: LoginHumanCheck) {
  const reset = vi.fn(() => check.receive(null));
  check.attach({ reset });
  return { reset };
}

function respond(status: number, data: Record<string, unknown> = {}) {
  return vi.fn(
    async () =>
      ({
        ok: status >= 200 && status < 300,
        json: async () => data,
      }) as Response,
  );
}

function sentBody(fetchImpl: ReturnType<typeof vi.fn>, call = 0) {
  const init = fetchImpl.mock.calls[call][1] as RequestInit;
  return JSON.parse(init.body as string) as Record<string, unknown>;
}

const credentials = {
  email: "pessoa@exemplo.test",
  password: "senha-ficticia",
};

describe("sendLoginRequest — tentativa depois de erro", () => {
  it.each([
    [401, { error: "E-mail ou senha incorretos." }],
    [401, { error: "Código incorreto.", locked: true }],
    [429, { error: "Muitas tentativas." }],
    [400, { error: "Confirme que você é uma pessoa antes de entrar." }],
  ])(
    "resposta %i: reseta o widget e o próximo envio leva o token novo",
    async (status, data) => {
      const check = new LoginHumanCheck(true);
      const { reset } = widget(check);
      check.receive("token-1");

      const first = respond(status, data);
      const r1 = await sendLoginRequest({
        check,
        body: credentials,
        fetchImpl: first,
      });
      expect(r1).toEqual({ kind: "response", ok: false, data });
      expect(sentBody(first).turnstileToken).toBe("token-1");
      expect(reset).toHaveBeenCalledTimes(1);

      check.receive("token-2");
      const second = respond(200, { ok: true });
      await sendLoginRequest({ check, body: credentials, fetchImpl: second });
      expect(sentBody(second).turnstileToken).toBe("token-2");
    },
  );

  it("erro de rede: reseta o widget e não reaproveita o token", async () => {
    const check = new LoginHumanCheck(true);
    const { reset } = widget(check);
    check.receive("token-1");
    const failing = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(
      await sendLoginRequest({ check, body: credentials, fetchImpl: failing }),
    ).toEqual({ kind: "network" });
    expect(reset).toHaveBeenCalledTimes(1);

    check.receive("token-2");
    const next = respond(200);
    await sendLoginRequest({ check, body: credentials, fetchImpl: next });
    expect(sentBody(next).turnstileToken).toBe("token-2");
  });

  it("sem token novo ainda: não envia e pede para aguardar", async () => {
    const check = new LoginHumanCheck(true);
    widget(check);
    check.receive("token-1");
    await sendLoginRequest({
      check,
      body: credentials,
      fetchImpl: respond(401),
    });

    const next = respond(200);
    const result = await sendLoginRequest({
      check,
      body: credentials,
      fetchImpl: next,
      readFallback: () => "token-1",
    });
    expect(result).toEqual({ kind: "human", block: "renewing" });
    expect(next).not.toHaveBeenCalled();
  });

  it("input oculto só vale antes do primeiro envio", async () => {
    const check = new LoginHumanCheck(true);
    widget(check);
    const hidden = () => "token-do-input";

    const first = respond(401);
    await sendLoginRequest({
      check,
      body: credentials,
      fetchImpl: first,
      readFallback: hidden,
    });
    expect(sentBody(first).turnstileToken).toBe("token-do-input");

    const second = respond(200);
    const result = await sendLoginRequest({
      check,
      body: credentials,
      fetchImpl: second,
      readFallback: hidden,
    });
    expect(result.kind).toBe("human");
    expect(second).not.toHaveBeenCalled();
  });

  it("token expirado: não envia o token antigo", async () => {
    const check = new LoginHumanCheck(true);
    widget(check);
    check.receive("token-1");
    check.receive(null);
    const next = respond(200);
    const result = await sendLoginRequest({
      check,
      body: credentials,
      fetchImpl: next,
      readFallback: () => "token-1",
    });
    expect(result).toEqual({ kind: "human", block: "missing" });
    expect(next).not.toHaveBeenCalled();
  });

  it("sucesso: não reseta (a tela sai do login)", async () => {
    const check = new LoginHumanCheck(true);
    const { reset } = widget(check);
    check.receive("token-1");
    await sendLoginRequest({
      check,
      body: credentials,
      fetchImpl: respond(200),
    });
    expect(reset).not.toHaveBeenCalled();
  });

  it("sem site key no build: envia sem token, como antes", async () => {
    const check = new LoginHumanCheck(false);
    const next = respond(401);
    const result = await sendLoginRequest({
      check,
      body: credentials,
      fetchImpl: next,
    });
    expect(result.kind).toBe("response");
    expect(sentBody(next)).not.toHaveProperty("turnstileToken");
  });
});

describe("sendLoginRequest — reenviar código", () => {
  it("envia turnstileToken junto com resendCode e reseta depois", async () => {
    const check = new LoginHumanCheck(true);
    const { reset } = widget(check);
    check.receive("token-1");
    const resend = respond(401, {
      error: "Enviamos um novo código.",
      locked: true,
    });
    await sendLoginRequest({
      check,
      body: { ...credentials, resendCode: true },
      renewAfter: "always",
      fetchImpl: resend,
    });
    expect(sentBody(resend)).toMatchObject({
      resendCode: true,
      turnstileToken: "token-1",
    });
    expect(reset).toHaveBeenCalledTimes(1);

    check.receive("token-2");
    const unlock = respond(200);
    await sendLoginRequest({
      check,
      body: { ...credentials, unlockCode: "123456" },
      fetchImpl: unlock,
    });
    expect(sentBody(unlock).turnstileToken).toBe("token-2");
  });

  it("renewAfter always reseta mesmo com resposta de sucesso", async () => {
    const check = new LoginHumanCheck(true);
    const { reset } = widget(check);
    check.receive("token-1");
    await sendLoginRequest({
      check,
      body: { ...credentials, resendCode: true },
      renewAfter: "always",
      fetchImpl: respond(200),
    });
    expect(reset).toHaveBeenCalledTimes(1);
  });
});

describe("LoginForm usa o envio com token de uso único", () => {
  const src = fs.readFileSync(
    path.resolve(__dirname, "../../app/painel/login/LoginForm.tsx"),
    "utf8",
  );

  it("login e reenvio passam por sendLoginRequest, sem fetch direto", () => {
    expect(src.match(/sendLoginRequest\(/g)).toHaveLength(2);
    expect(src).not.toMatch(/fetch\(\s*["']\/api\/auth\/login/);
    expect(src).toMatch(/renewAfter:\s*"always"[\s\S]*resendCode:\s*true/);
  });
});
