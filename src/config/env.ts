import { resolvePublicUrl } from "./public-url";

// DECOUPLE-SEC-01 (docs/legispro/decoupling/KARINE_SITE_INVENTORY.md):
// nenhum valor aqui deve assumir a identidade da Karine Paulino Advocacia
// como padrão do LegisPro. Cada tenant/ambiente que precisar de analytics,
// verificação de site ou domínio público próprio define isso via variável
// de ambiente — sem esses valores, os recursos correspondentes ficam
// desativados (fail-safe), nunca herdando dados de um tenant específico.
export const env = {
  // IDs públicos (visíveis no HTML renderizado, não são segredo), mas
  // pertencem à propriedade de Analytics/Pixel da Karine — sem fallback:
  // o LegisPro não tem GA/Pixel próprios ainda, e nenhum tenant deve
  // enviar dados para a conta de outro tenant por omissão de config.
  GA_ID: process.env.NEXT_PUBLIC_GA_ID || "",
  GA_ID_2: process.env.NEXT_PUBLIC_GA_ID_2 || "",
  FB_PIXEL_ID: process.env.NEXT_PUBLIC_FB_PIXEL_ID || "",
  GA_ADS_ID: process.env.NEXT_PUBLIC_GA_ADS_ID || "",
  GOOGLE_MAPS_API_KEY: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "",
  // SITE_URL alimenta lógica real (metadataBase, canonical, hreflang,
  // e-mails, redirect URI do Google). resolvePublicUrl() lê APP_URL/SITE_URL
  // em runtime no servidor e NEXT_PUBLIC_SITE_URL do build. Em produção,
  // localhost/127.0.0.1 são ignorados e o fallback é o domínio do produto
  // (nunca o de um tenant).
  SITE_URL: resolvePublicUrl(),
  // Token de verificação do Google Search Console é amarrado à propriedade
  // (site) verificada — o da Karine não serve para nenhum outro domínio.
  // Token público de verificação do Search Console (não é segredo). A variável
  // de ambiente, se existir, vale mais que este padrão.
  GOOGLE_SITE_VERIFICATION:
    process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ||
    "XZ5swTY5zEFhBwJ_NXXmnCZ5VfrsM6bZTUaOO03gd6Q",
} as const;
