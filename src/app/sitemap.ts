import type { MetadataRoute } from "next";
import { env } from "@/config/env";

/**
 * Sitemap do LegisPro: só a landing pública (`/`). O painel, o login e a API
 * são `noindex`/bloqueados e não entram. Sem `lastmod`: não há data real de
 * mudança e uma data de build seria falsa (checklist de SEO, §C).
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${env.SITE_URL}/` }];
}
