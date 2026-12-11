/**
 * Obtenção de token do Cloudflare Turnstile no cliente (modo managed).
 *
 * Carrega o script sob demanda e executa o widget para gerar um token, sem
 * poluir o JSX. O widget só aparece quando o Cloudflare exige interação
 * (`appearance: "interaction-only"`); nos demais casos o token sai sozinho.
 *
 * Devolve undefined — sem carregar script nem criar elemento — quando:
 *  - NEXT_PUBLIC_TURNSTILE_SITE_KEY não existe no build (o servidor, sem
 *    segredo, libera em dev);
 *  - não há `window`;
 *  - a rota é do painel (/painel e filhas): o painel nunca usa o widget.
 * Também devolve undefined se o script falhar ou o tempo esgotar.
 */

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  execute: (id: string, opts?: Record<string, unknown>) => void;
  reset: (id: string) => void;
  remove?: (id: string) => void;
}

/** Tempo para o Cloudflare emitir o token sem interação. */
const TOKEN_TIMEOUT_MS = 8000;
/** Tempo quando o Cloudflare pede o checkbox (a pessoa precisa clicar). */
const INTERACTIVE_TIMEOUT_MS = 60000;

function getTurnstileApi(): TurnstileApi | undefined {
  return (window as unknown as { turnstile?: TurnstileApi }).turnstile;
}

let scriptPromise: Promise<void> | null = null;
let widgetId: string | null = null;
let container: HTMLElement | null = null;

/** Rotas do painel (/painel e filhas) — nunca carregam o Turnstile. */
export function isPanelPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return pathname === "/painel" || pathname.startsWith("/painel/");
}

function loadScript(): Promise<void> {
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      // Permite nova tentativa no próximo pedido protegido.
      scriptPromise = null;
      reject(new Error("turnstile_script_failed"));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/** Contêiner do widget: canto inferior direito, criado por DOM (fora do JSX). */
function ensureContainer(): HTMLElement {
  if (!container) {
    container = document.createElement("div");
    container.style.position = "fixed";
    container.style.right = "16px";
    container.style.bottom = "16px";
    container.style.zIndex = "2147483000";
    document.body.appendChild(container);
  }
  return container;
}

interface PendingRequest {
  finish: (value: string | undefined) => void;
  extendTimeout: () => void;
}

/** Pedido em andamento: os callbacks do widget (registrados uma única vez no
 * `render`) sempre falam com o pedido atual, não com o primeiro. */
let pending: PendingRequest | null = null;
/** Fila: o widget é único, então os pedidos protegidos andam um por vez. */
let queue: Promise<unknown> = Promise.resolve();

async function requestToken(siteKey: string): Promise<string | undefined> {
  try {
    await loadScript();
    const turnstile = getTurnstileApi();
    if (!turnstile) return undefined;

    const host = ensureContainer();

    return await new Promise<string | undefined>((resolve) => {
      let timeout: ReturnType<typeof setTimeout>;
      const finish = (value: string | undefined) => {
        clearTimeout(timeout);
        if (pending === request) pending = null;
        resolve(value);
      };
      const arm = (ms: number) => {
        clearTimeout(timeout);
        timeout = setTimeout(() => finish(undefined), ms);
      };
      const request: PendingRequest = {
        finish,
        // O Cloudflare pediu o checkbox: dá tempo para a pessoa clicar.
        extendTimeout: () => arm(INTERACTIVE_TIMEOUT_MS),
      };
      pending = request;
      arm(TOKEN_TIMEOUT_MS);

      try {
        if (widgetId === null) {
          widgetId = turnstile.render(host, {
            sitekey: siteKey,
            // Managed: o widget só aparece se o Cloudflare exigir interação.
            appearance: "interaction-only",
            execution: "execute",
            callback: (token: string) => pending?.finish(token),
            "error-callback": () => pending?.finish(undefined),
            "timeout-callback": () => pending?.finish(undefined),
            "unsupported-callback": () => pending?.finish(undefined),
            "before-interactive-callback": () => pending?.extendTimeout(),
            "expired-callback": () => {},
          });
        } else {
          // Token é de uso único: cada pedido protegido pede um novo.
          turnstile.reset(widgetId);
        }
        turnstile.execute(widgetId);
      } catch {
        finish(undefined);
      }
    });
  } catch {
    return undefined;
  }
}

/** Widget do login montado. Sem widget (sem chave ou script), tudo é no-op. */
export interface LoginTurnstileWidget {
  remove: () => void;
  /** Descarta o token atual e pede outro ao Cloudflare (uso único). */
  reset: () => void;
}

const NO_LOGIN_WIDGET: LoginTurnstileWidget = {
  remove: () => undefined,
  reset: () => undefined,
};

/**
 * Widget visível só na tela de login. O restante do painel continua sem
 * Turnstile (`getTurnstileToken` recusa `/painel`). Agentes entram pela API,
 * não por este widget.
 */
export async function mountLoginTurnstile(
  host: HTMLElement,
  onToken: (token: string | null) => void,
): Promise<LoginTurnstileWidget> {
  const siteKey = (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "").trim();
  if (!siteKey) return NO_LOGIN_WIDGET;
  try {
    await loadScript();
  } catch {
    return NO_LOGIN_WIDGET;
  }
  const turnstile = getTurnstileApi();
  if (!turnstile) return NO_LOGIN_WIDGET;
  const widgetId = turnstile.render(host, {
    sitekey: siteKey,
    appearance: "always",
    callback: (token: string) => onToken(token),
    "expired-callback": () => onToken(null),
    "error-callback": () => onToken(null),
  });
  return {
    remove: () => turnstile.remove?.(widgetId),
    reset: () => {
      onToken(null);
      try {
        turnstile.reset(widgetId);
      } catch {
        // Widget já removido: o próximo envio avisa que falta a verificação.
      }
    },
  };
}

/** Retorna um token Turnstile válido, ou undefined se indisponível/sem chave. */
export async function getTurnstileToken(): Promise<string | undefined> {
  const siteKey = (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "").trim();
  if (!siteKey || typeof window === "undefined") return undefined;
  if (isPanelPath(window.location?.pathname)) return undefined;

  const run = queue.then(() => requestToken(siteKey));
  queue = run.catch(() => undefined);
  return run;
}
