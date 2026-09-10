/** @type {import('next-sitemap').IConfig} */

// Mesmo padrão de fallback de src/config/env.ts — este arquivo roda em
// Node puro no postbuild (fora do bundle Next.js), então lê process.env
// diretamente em vez de importar o módulo TS.
//
// DECOUPLE-05 (docs/legispro/decoupling/KARINE_SITE_INVENTORY.md) — o
// LegisPro (SaaS) não hospeda mais um site institucional público: a rota
// raiz é um redirect para /painel/login (ver src/app/page.tsx) e todo o
// resto do domínio é o painel autenticado (excluído do sitemap abaixo) ou
// API. As entradas de prioridade/exclude para rotas de marketing
// (/servicos, /atuacao, /blog, /contato, /quem-somos, /agendamento,
// /politicas) foram removidas junto com as próprias rotas — não existem
// mais no runtime. `getPageImages`, presente numa versão anterior deste
// arquivo, nunca era chamada por `transform` (dead code) e foi removida.
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

module.exports = {
  siteUrl: SITE_URL,
  generateRobotsTxt: false, // Desabilitado para usar o arquivo manual (public/robots.txt)
  generateIndexSitemap: false,
  exclude: ["/painel/*", "/api/*", "/admin/*"],
  robotsTxtOptions: {
    policies: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/painel/", "/api/", "/admin/"],
      },
    ],
    additionalSitemaps: [`${SITE_URL}/sitemap.xml`],
  },
  changefreq: "monthly",
  priority: 0.5,
  sitemapSize: 7000,
};
