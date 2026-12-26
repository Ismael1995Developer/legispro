/** Páginas públicas indexáveis: sitemap e cache da Cloudflare leem daqui. */
export const PUBLIC_PAGES = [
  "/",
  "/funcionalidades/monitoramento-publicacoes-oab",
  "/funcionalidades/controle-de-prazos-juridicos",
  "/para-advogados-autonomos",
] as const;

export type PublicPage = (typeof PUBLIC_PAGES)[number];
