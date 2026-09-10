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
  // SITE_URL alimenta lógica real (ex.: redirect URI da integração Google
  // em src/lib/integracoes/google.ts) — por isso precisa de um valor válido
  // para o construtor URL() mesmo sem configuração explícita. O fallback é
  // deliberadamente local/neutro: cada ambiente real (produção, staging)
  // DEVE definir NEXT_PUBLIC_SITE_URL explicitamente; nunca usar aqui um
  // domínio de um tenant específico.
  SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  // Token de verificação do Google Search Console é amarrado à propriedade
  // (site) verificada — o da Karine não serve para nenhum outro domínio.
  GOOGLE_SITE_VERIFICATION:
    process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || "",
} as const;
