/**
 * Plano e oferta de upgrade que a LeadForge manda no provision (Feature-037 da
 * LeadForge), para o e-mail de boas-vindas do titular. O preço é calculado lá
 * (autoridade); aqui só se valida e exibe.
 *
 * Opcional e tolerante: sem o campo, ou com o campo inválido, o e-mail sai sem
 * a oferta — a criação do escritório nunca é recusada por isso. O link da
 * oferta só vale se apontar para a LeadForge (o domínio da ponte ou o domínio
 * público dela), para nunca pôr um link de terceiro num e-mail com a marca.
 */
import { z } from "zod";
import type { UpgradeOffer } from "./templates/parts";

const LEADFORGE_ORIGINS = [
  "https://leadforgedigital.com.br",
  "https://www.leadforgedigital.com.br",
];

const shortText = (max: number) => z.string().trim().min(1).max(max);

const planSchema = z.object({
  label: shortText(30),
  upgrade: z
    .object({
      title: shortText(120),
      priceLabel: shortText(120),
      highlights: z.array(shortText(80)).max(4),
      url: z.string().url().max(300),
      cta: shortText(40),
    })
    .nullable(),
});

export interface WelcomePlan {
  label: string;
  upgrade: UpgradeOffer | null;
}

function allowedOrigins(env: Readonly<Record<string, string | undefined>>) {
  const origins = new Set(LEADFORGE_ORIGINS);
  try {
    const bridge = env.LEADFORGE_BRIDGE_URL?.trim();
    if (bridge) origins.add(new URL(bridge).origin);
  } catch {
    // URL da ponte inválida: vale só o domínio público.
  }
  return origins;
}

export function parseWelcomePlan(
  raw: unknown,
  env: Readonly<Record<string, string | undefined>> = process.env,
): WelcomePlan | null {
  const parsed = planSchema.safeParse(raw);
  if (!parsed.success) return null;
  const { label, upgrade } = parsed.data;
  if (!upgrade) return { label, upgrade: null };
  let origin: string;
  try {
    origin = new URL(upgrade.url).origin;
  } catch {
    return { label, upgrade: null };
  }
  return {
    label,
    upgrade: allowedOrigins(env).has(origin) ? upgrade : null,
  };
}
