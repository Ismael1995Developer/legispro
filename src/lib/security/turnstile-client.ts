/**
 * Obtenção de token do Cloudflare Turnstile no cliente (modo invisível).
 *
 * Carrega o script sob demanda e executa um widget invisível para gerar um
 * token, sem poluir o JSX. Se NEXT_PUBLIC_TURNSTILE_SITE_KEY não estiver
 * definida, retorna undefined (o servidor, sem segredo, libera em dev).
 */

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  execute: (id: string, opts?: Record<string, unknown>) => void;
  reset: (id: string) => void;
}

function getTurnstileApi(): TurnstileApi | undefined {
  return (window as unknown as { turnstile?: TurnstileApi }).turnstile;
}

let scriptPromise: Promise<void> | null = null;
let widgetId: string | null = null;
let container: HTMLElement | null = null;

function loadScript(): Promise<void> {
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("turnstile_script_failed"));
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/** Retorna um token Turnstile válido, ou undefined se indisponível/sem chave. */
export async function getTurnstileToken(): Promise<string | undefined> {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  if (!siteKey || typeof window === "undefined") return undefined;

  try {
    await loadScript();
    const turnstile = getTurnstileApi();
    if (!turnstile) return undefined;

    if (!container) {
      container = document.createElement("div");
      container.style.display = "none";
      document.body.appendChild(container);
    }

    return await new Promise<string | undefined>((resolve) => {
      const timeout = setTimeout(() => resolve(undefined), 8000);
      const finish = (value: string | undefined) => {
        clearTimeout(timeout);
        resolve(value);
      };

      try {
        if (widgetId === null) {
          widgetId = turnstile.render(container as HTMLElement, {
            sitekey: siteKey,
            size: "invisible",
            callback: (token: string) => finish(token),
            "error-callback": () => finish(undefined),
            "expired-callback": () => {},
          });
        } else {
          turnstile.reset(widgetId);
        }
        turnstile.execute(widgetId, { sitekey: siteKey });
      } catch {
        finish(undefined);
      }
    });
  } catch {
    return undefined;
  }
}
