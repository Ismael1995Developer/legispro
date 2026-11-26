/**
 * Lista de espera da landing. O cadastro mora na LeadForge
 * (`SaasWaitlist`, slug em `LEADFORGE_WAITLIST_SLUG`, padrão `legispro`).
 * A página só lê o texto público do aceite. A gravação passa pela rota de
 * máquina, com o segredo da ponte, para o anti-bot valer no domínio do LegisPro.
 */

import { z } from "zod";
import { readIaBridgeConfig } from "@/lib/ia/leadforge-client";
import { readLeadforgeBase } from "@/lib/landing/offer";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function waitlistSlug(
  env: Readonly<Record<string, string | undefined>> = process.env,
): string {
  const slug = env.LEADFORGE_WAITLIST_SLUG?.trim() || "legispro";
  return SLUG.test(slug) && slug.length <= 80 ? slug : "legispro";
}

const publicSchema = z.object({
  purpose: z.string().max(500),
  consentText: z.string().min(1).max(2000),
  consentVersion: z.number().int().min(1),
  open: z.boolean(),
});

export type PublicWaitlist = z.infer<typeof publicSchema>;

export async function fetchPublicWaitlist(
  fetchImpl: typeof fetch = fetch,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<PublicWaitlist | null> {
  const base = readLeadforgeBase(env);
  if (!base) return null;
  const slug = waitlistSlug(env);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetchImpl(
      `${base}/api/public/saas/lista-espera/${slug}`,
      { signal: controller.signal, cache: "no-store" },
    );
    if (!response.ok) return null;
    const parsed = publicSchema.safeParse(await response.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface WaitlistSignup {
  name: string;
  email: string;
  instagram: string;
  consentVersion: number;
}

export type WaitlistSignupResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

/** Encaminha o cadastro já validado. Nunca lança. */
export async function submitWaitlistSignup(
  input: WaitlistSignup,
  fetchImpl: typeof fetch = fetch,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<WaitlistSignupResult> {
  const bridge = readIaBridgeConfig(env);
  if (!bridge) {
    return {
      ok: false,
      status: 503,
      error: "A lista de espera não está disponível agora.",
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetchImpl(
      `${bridge.baseUrl}/api/platform/legispro/lista-espera`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-platform-secret": bridge.secret,
        },
        body: JSON.stringify({
          slug: waitlistSlug(env),
          name: input.name,
          email: input.email,
          instagram: input.instagram,
          consent: true,
          consentVersion: input.consentVersion,
        }),
        signal: controller.signal,
        cache: "no-store",
      },
    );
    if (response.ok) return { ok: true };
    const body = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    return {
      ok: false,
      status: response.status,
      error: body?.error ?? "Não foi possível enviar agora.",
    };
  } catch {
    return {
      ok: false,
      status: 503,
      error: "Não foi possível conectar. Tente de novo em instantes.",
    };
  } finally {
    clearTimeout(timer);
  }
}
