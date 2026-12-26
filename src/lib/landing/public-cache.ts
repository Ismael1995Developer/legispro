import { PUBLIC_PAGES } from "./public-pages";

/**
 * Cache compartilhado da home e das páginas de marketing.
 *
 * A Cloudflare guarda o HTML por 5 minutos e pode servir a cópia velha
 * por mais 10 enquanto busca a nova. O HTML não pode variar por visitante:
 * cookie, pixel e Turnstile ficam no cliente.
 */
export const PUBLIC_PAGE_REVALIDATE_SECONDS = 300;

export const PUBLIC_PAGE_CACHE =
  "public, s-maxage=300, stale-while-revalidate=600";

/** Home e páginas de funcionalidade. Login e painel continuam sem cache. */
export function isPublicMarketingPath(pathname: string): boolean {
  return (PUBLIC_PAGES as readonly string[]).includes(pathname);
}
