import type { MetadataRoute } from "next";
import { env } from "@/config/env";
import { PUBLIC_PAGES } from "@/lib/landing/public-pages";

/**
 * Sitemap do LegisPro: só as páginas públicas. O painel, o login e a API são
 * `noindex`/bloqueados e não entram. Sem `lastmod`: não há data real de
 * mudança e uma data de build seria falsa (checklist de SEO, §C).
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PAGES.map((path) => ({ url: `${env.SITE_URL}${path}` }));
}
