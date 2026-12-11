import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Feature-051 — cliente do Turnstile (modo managed). Ambiente node: `window`,
 * `document` e `window.turnstile` são falsos, e o estado do módulo (script,
 * widget, contêiner) é reiniciado a cada caso com `vi.resetModules`.
 * Nenhuma chave real: a site key é fictícia.
 */

type Opts = Record<string, unknown>;

interface Fake {
  createdTags: string[];
  appended: unknown[];
  scriptMode: "load" | "error";
  api: {
    render: ReturnType<typeof vi.fn>;
    execute: ReturnType<typeof vi.fn>;
    reset: ReturnType<typeof vi.fn>;
  };
  /** Opções do último render (callbacks incluídos). */
  lastOpts: () => Opts;
  /** O que o widget faz quando `execute` é chamado. */
  onExecute: (opts: Opts) => void;
}

function install(pathname: string): Fake {
  const fake: Fake = {
    createdTags: [],
    appended: [],
    scriptMode: "load",
    api: { render: vi.fn(), execute: vi.fn(), reset: vi.fn() },
    lastOpts: () => fake.api.render.mock.calls.at(-1)![1] as Opts,
    onExecute: () => {},
  };
  fake.api.render.mockImplementation(() => "widget-1");
  fake.api.execute.mockImplementation(() => fake.onExecute(fake.lastOpts()));

  const doc = {
    createElement: (tag: string) => {
      fake.createdTags.push(tag);
      return { style: {} as Record<string, string> } as Record<string, unknown>;
    },
    head: {
      appendChild: (el: Record<string, unknown>) => {
        fake.appended.push(el);
        queueMicrotask(() => {
          if (fake.scriptMode === "error") (el.onerror as () => void)();
          else (el.onload as () => void)();
        });
      },
    },
    body: { appendChild: (el: unknown) => fake.appended.push(el) },
  };
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", { location: { pathname }, turnstile: fake.api });
  return fake;
}

async function load() {
  vi.resetModules();
  return import("./turnstile-client");
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site-key-de-teste");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("isPanelPath", () => {
  it("é verdadeiro para /painel e filhas, falso para o resto", async () => {
    const { isPanelPath } = await load();
    expect(isPanelPath("/painel")).toBe(true);
    expect(isPanelPath("/painel/clientes/1")).toBe(true);
    expect(isPanelPath("/painelx")).toBe(false);
    expect(isPanelPath("/")).toBe(false);
    expect(isPanelPath(undefined)).toBe(false);
  });
});

describe("getTurnstileToken", () => {
  it("sem site key: undefined, sem script nem elemento", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    const fake = install("/");
    const { getTurnstileToken } = await load();
    expect(await getTurnstileToken()).toBeUndefined();
    expect(fake.createdTags).toEqual([]);
  });

  it("sem window (servidor): undefined", async () => {
    vi.stubGlobal("window", undefined);
    const { getTurnstileToken } = await load();
    expect(await getTurnstileToken()).toBeUndefined();
  });

  it.each([
    "/painel",
    "/painel/login",
    "/painel/clientes",
    "/painel/financeiro/1",
  ])(
    "em %s: undefined, sem carregar o script nem criar elemento",
    async (path) => {
      const fake = install(path);
      const { getTurnstileToken } = await load();
      expect(await getTurnstileToken()).toBeUndefined();
      expect(fake.createdTags).toEqual([]);
      expect(fake.appended).toEqual([]);
      expect(fake.api.render).not.toHaveBeenCalled();
    },
  );

  it("login monta o widget visível mesmo dentro de /painel", async () => {
    const fake = install("/painel/login");
    const host = { style: {} } as HTMLElement;
    const { mountLoginTurnstile } = await load();
    const widget = await mountLoginTurnstile(host, () => undefined);
    expect(fake.api.render).toHaveBeenCalledTimes(1);
    expect(fake.lastOpts().appearance).toBe("always");
    expect(fake.lastOpts().sitekey).toBe("site-key-de-teste");
    expect(() => widget.remove()).not.toThrow();
  });

  it("login: reset limpa o token e reseta o widget montado", async () => {
    const fake = install("/painel/login");
    const host = { style: {} } as HTMLElement;
    const tokens: Array<string | null> = [];
    const { mountLoginTurnstile } = await load();
    const widget = await mountLoginTurnstile(host, (t) => tokens.push(t));
    (fake.lastOpts().callback as (t: string) => void)("token-1");
    widget.reset();
    expect(fake.api.reset).toHaveBeenCalledWith("widget-1");
    expect(tokens).toEqual(["token-1", null]);
  });

  it("login sem site key: reset e remove não fazem nada", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    const fake = install("/painel/login");
    const { mountLoginTurnstile } = await load();
    const widget = await mountLoginTurnstile(
      { style: {} } as HTMLElement,
      () => undefined,
    );
    widget.reset();
    widget.remove();
    expect(fake.api.render).not.toHaveBeenCalled();
    expect(fake.api.reset).not.toHaveBeenCalled();
  });

  it("página pública: renderiza em modo managed e devolve o token", async () => {
    const fake = install("/");
    fake.onExecute = (opts) =>
      (opts.callback as (t: string) => void)("token-de-teste");
    const { getTurnstileToken } = await load();
    expect(await getTurnstileToken()).toBe("token-de-teste");
    const opts = fake.lastOpts();
    expect(opts.sitekey).toBe("site-key-de-teste");
    expect(opts).not.toHaveProperty("size");
    expect(opts.appearance).toBe("interaction-only");
    expect(fake.createdTags).toContain("script");
  });

  it("segundo pedido: reseta o widget e pede token novo (uso único)", async () => {
    const fake = install("/");
    let n = 0;
    fake.onExecute = (opts) =>
      (opts.callback as (t: string) => void)(`token-${++n}`);
    const { getTurnstileToken } = await load();
    expect(await getTurnstileToken()).toBe("token-1");
    expect(await getTurnstileToken()).toBe("token-2");
    expect(fake.api.render).toHaveBeenCalledTimes(1);
    expect(fake.api.reset).toHaveBeenCalledWith("widget-1");
    expect(fake.createdTags.filter((t) => t === "script")).toHaveLength(1);
  });

  it("erro do widget: undefined", async () => {
    const fake = install("/");
    fake.onExecute = (opts) => (opts["error-callback"] as () => void)();
    const { getTurnstileToken } = await load();
    expect(await getTurnstileToken()).toBeUndefined();
  });

  it("script que falha: undefined", async () => {
    const fake = install("/");
    fake.scriptMode = "error";
    const { getTurnstileToken } = await load();
    expect(await getTurnstileToken()).toBeUndefined();
    expect(fake.api.render).not.toHaveBeenCalled();
  });

  it("tempo esgotado sem token: undefined", async () => {
    vi.useFakeTimers();
    install("/");
    const { getTurnstileToken } = await load();
    const pending = getTurnstileToken();
    await vi.advanceTimersByTimeAsync(8000);
    expect(await pending).toBeUndefined();
  });

  it("checkbox exigido: o tempo sobe e o token chega depois dos 8 s", async () => {
    vi.useFakeTimers();
    const fake = install("/");
    fake.onExecute = (opts) => {
      (opts["before-interactive-callback"] as () => void)();
      setTimeout(
        () => (opts.callback as (t: string) => void)("token-clicado"),
        20000,
      );
    };
    const { getTurnstileToken } = await load();
    const pending = getTurnstileToken();
    await vi.advanceTimersByTimeAsync(20000);
    expect(await pending).toBe("token-clicado");
  });
});
