/**
 * Verificação do Cloudflare Turnstile (server-side).
 *
 * Degrada com segurança: se TURNSTILE_SECRET_KEY não estiver configurada
 * (ex.: ambiente de dev), a verificação é considerada aprovada — assim o site
 * continua funcionando sem as chaves. Em produção, configure as duas chaves
 * (NEXT_PUBLIC_TURNSTILE_SITE_KEY no cliente + TURNSTILE_SECRET_KEY no servidor)
 * para que a proteção seja realmente aplicada.
 */

const SITEVERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export interface TurnstileResult {
  success: boolean;
  reason?: string;
  notConfigured?: boolean;
}

/** Fontes (source) que gravam dados pessoais e, portanto, exigem Turnstile. */
export function requiresTurnstile(source: string | undefined): boolean {
  return source === "assistant" || source === "form" || source === "newsletter";
}

export async function verifyTurnstile(
  token: string | undefined,
  ip?: string,
): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();

  // Sem segredo configurado → não bloquear (modo dev / sem proteção ativa).
  if (!secret) {
    return { success: true, notConfigured: true, reason: "not_configured" };
  }

  if (!token) {
    return { success: false, reason: "missing_token" };
  }

  try {
    const form = new URLSearchParams();
    form.append("secret", secret);
    form.append("response", token);
    if (ip && ip !== "unknown") form.append("remoteip", ip);

    const res = await fetch(SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
      // Feature-046.5: sem resposta em 8 s, a verificação falha (nega), como
      // qualquer erro de rede aqui.
      signal: AbortSignal.timeout(8_000),
    });

    const data = (await res.json()) as {
      success: boolean;
      "error-codes"?: string[];
    };

    return {
      success: Boolean(data.success),
      reason: data["error-codes"]?.join(",") || undefined,
    };
  } catch {
    return { success: false, reason: "verify_request_failed" };
  }
}
