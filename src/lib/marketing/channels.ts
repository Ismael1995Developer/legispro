/**
 * Vocabulário único de canal de aquisição — compartilhado por `Lead.source`
 * (classificado automaticamente, ver `../crm/source-classification.ts`),
 * `Client.acquisitionChannel` (selecionado manualmente) e
 * `MarketingInvestment.channel` (lançamento manual de investimento). Um só
 * lugar evita que CPL/CAC/ROAS por canal fiquem com rótulos divergentes.
 */

export const MARKETING_CHANNELS = [
  "SITE",
  "GOOGLE_BUSINESS",
  "GOOGLE_ADS",
  "FACEBOOK",
  "INSTAGRAM",
  "META_ADS",
  "WHATSAPP",
  "INDICACAO",
  "ORGANICO",
  "MANUAL",
  "OUTRO",
] as const;

export type MarketingChannel = (typeof MARKETING_CHANNELS)[number];

export const MARKETING_CHANNEL_LABELS: Record<MarketingChannel, string> = {
  SITE: "Site",
  GOOGLE_BUSINESS: "Google Meu Negócio",
  GOOGLE_ADS: "Google Ads",
  FACEBOOK: "Facebook",
  INSTAGRAM: "Instagram",
  META_ADS: "Meta Ads",
  WHATSAPP: "WhatsApp",
  INDICACAO: "Indicação",
  ORGANICO: "Orgânico (busca)",
  MANUAL: "Cadastro manual",
  OUTRO: "Outro",
};

/** Canais que só fazem sentido como origem SELECIONADA manualmente (por um
 * lead vindo do site, nunca são inferidos automaticamente do referrer/UTM). */
export const MANUAL_ONLY_CHANNELS: MarketingChannel[] = ["INDICACAO", "MANUAL"];

/** Canais pagos — só estes entram em CPL/CAC/ROAS por padrão (investimento
 * de marketing não existe para orgânico/indicação/manual). */
export const PAID_CHANNELS: MarketingChannel[] = [
  "GOOGLE_ADS",
  "META_ADS",
  "FACEBOOK",
  "INSTAGRAM",
];

export function marketingChannelLabel(channel: string): string {
  return (
    MARKETING_CHANNEL_LABELS[channel as MarketingChannel] ?? channel ?? "—"
  );
}

export function isMarketingChannel(value: string): value is MarketingChannel {
  return (MARKETING_CHANNELS as readonly string[]).includes(value);
}

/** Só canais pagos entram em CPL/CAC/ROAS — mesmo que um lançamento manual
 * tenha sido registrado (por engano) contra um canal orgânico/indicação,
 * essas métricas continuam null para ele (Épico 22). */
export function isPaidChannel(channel: string): boolean {
  return (PAID_CHANNELS as string[]).includes(channel);
}

/** Canais só-manuais nunca exigem externalCampaignId/externalAccountId e
 * nunca tentam um cruzamento com campanha sincronizada (Épico 23). */
export function isManualOnlyChannel(channel: string): boolean {
  return (MANUAL_ONLY_CHANNELS as string[]).includes(channel);
}
