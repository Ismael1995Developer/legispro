/** @type {import('next-sitemap').IConfig} */

// Mesma regra de src/config/public-url.ts — este arquivo roda em Node
// puro no postbuild (fora do bundle Next.js), então a lógica é repetida
// aqui em vez de importar o módulo TS.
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
const PRODUCTION_PUBLIC_URL = "https://legispro.leadforgedigital.com.br";
const DEV_PUBLIC_URL = "http://localhost:3000";

function resolveSitemapUrl() {
  const raw = (
    process.env.APP_URL ||
    process.env.SITE_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    ""
  )
    .trim()
    .replace(/\/$/, "");
  const production = process.env.NODE_ENV === "production";
  let host = "";
  try {
    host = raw ? new URL(raw).hostname : "";
  } catch {
    host = "";
  }
  const loopback =
    !raw ||
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1";
  if (!raw || (production && loopback)) {
    return production ? PRODUCTION_PUBLIC_URL : DEV_PUBLIC_URL;
  }
  return raw;
}

const SITE_URL = resolveSitemapUrl();

module.exports = {
  siteUrl: SITE_URL,
  generateRobotsTxt: false, // Desabilitado para usar o arquivo manual (public/robots.txt)
  generateIndexSitemap: false,
  exclude: ["/painel/*", "/api/*", "/admin/*"],
  // A raiz é a landing do produto (Feature-032.2) e é dinâmica (lê os planos a
  // cada requisição), então o next-sitemap não a descobre sozinho.
  additionalPaths: async (config) => [await config.transform(config, "/")],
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
