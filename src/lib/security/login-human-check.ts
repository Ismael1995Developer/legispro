/**
 * Token do Turnstile na tela de login do painel.
 *
 * O token é de uso único e expira em cerca de 5 minutos. Cada POST para
 * /api/auth/login consome o token atual; depois de qualquer resposta que não
 * seja sucesso (e de erro de rede), o widget é resetado e o próximo envio só
 * sai com o token novo entregue pelo callback. O valor do input oculto
 * `cf-turnstile-response` só vale antes do primeiro envio: depois ele pode
 * guardar o token já usado.
 */

export interface LoginWidgetHandle {
  reset: () => void;
}

export type HumanCheckBlock =
  /** Ainda não houve verificação nesta tela. */
  | "missing"
  /** O widget foi resetado e o token novo ainda não chegou. */
  | "renewing";

export class LoginHumanCheck {
  private token: string | null = null;
  private widget: LoginWidgetHandle | null = null;
  private renewing = false;
  private fallbackUsable = true;

  /** `required` é falso quando o build não tem site key (o servidor libera). */
  constructor(readonly required: boolean) {}

  attach(widget: LoginWidgetHandle | null): void {
    this.widget = widget;
  }

  /** Callback do widget: token novo, ou null quando expira ou falha. */
  receive(token: string | null): void {
    this.token = token?.trim() || null;
    if (this.token) this.renewing = false;
    this.fallbackUsable = false;
  }

  /** Entrega o token uma única vez; null se não há token utilizável. */
  take(readFallback?: () => string | null | undefined): string | null {
    const fallback = this.fallbackUsable ? readFallback?.()?.trim() : "";
    const token = this.token || fallback || null;
    this.token = null;
    this.fallbackUsable = false;
    return token;
  }

  /** Motivo do bloqueio quando `take` não tem token. */
  get block(): HumanCheckBlock {
    return this.renewing ? "renewing" : "missing";
  }

  /** Descarta o token e pede outro ao widget. */
  renew(): void {
    this.token = null;
    this.fallbackUsable = false;
    this.renewing = true;
    this.widget?.reset();
  }
}

export interface LoginResponseBody {
  error?: string;
  locked?: boolean;
  planoUrl?: unknown;
}

export type LoginSendResult =
  | { kind: "human"; block: HumanCheckBlock }
  | { kind: "response"; ok: boolean; data: LoginResponseBody }
  | { kind: "network" };

export interface SendLoginOptions {
  check: LoginHumanCheck;
  body: Record<string, unknown>;
  /** Lê o input oculto do widget (só usado antes do primeiro envio). */
  readFallback?: () => string | null | undefined;
  /** `always`: reseta mesmo com sucesso (ex.: reenvio do código). */
  renewAfter?: "failure" | "always";
  fetchImpl?: typeof fetch;
}

/** POST /api/auth/login com um token que nunca foi enviado antes. */
export async function sendLoginRequest({
  check,
  body,
  readFallback,
  renewAfter = "failure",
  fetchImpl = fetch,
}: SendLoginOptions): Promise<LoginSendResult> {
  let turnstileToken: string | undefined;
  if (check.required) {
    const token = check.take(readFallback);
    if (!token) return { kind: "human", block: check.block };
    turnstileToken = token;
  }
  try {
    const res = await fetchImpl("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, turnstileToken }),
    });
    const data = (await res.json()) as LoginResponseBody;
    if (!res.ok || renewAfter === "always") check.renew();
    return { kind: "response", ok: res.ok, data };
  } catch {
    check.renew();
    return { kind: "network" };
  }
}
