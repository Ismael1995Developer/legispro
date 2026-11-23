import type { Metadata } from "next";
import { preload } from "react-dom";

/**
 * BUG-025: `next-sitemap.config.js`/`robots.txt` excluíam rotas antigas
 * (`/dashboard/*`, `/login`) que não existem mais — `/painel/*` (o prefixo
 * real hoje) nunca foi adicionado, e `public/sitemap.xml` chegou a listar
 * `/painel/login`. Isso cobre bloqueio por sitemap/robots (crawler bem
 * comportado); esta tag `noindex` cobre o caso de alguém linkar a URL de
 * fora (crawler que ignora robots.txt, ou um link direto) — nenhuma página
 * sob `/painel/**` deveria ser indexada, autenticada ou não.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function PainelRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Feature-046.7: o painel usa Lato Bold desde o login; a landing, não.
  preload("/fonts/Lato-Bold_3_11zon.woff2", {
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  });
  return children;
}
