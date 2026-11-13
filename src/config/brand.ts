/** Identidade do produto — fonte única (nome, logo, ícones, cores). */
export const BRAND = {
  name: "LegisPro",
  tagline: "Sistema jurídico",
  description: "LegisPro — sistema de gestão jurídica multi-tenant.",
  logo: "/brand/logo.png",
  logoWidth: 640,
  logoHeight: 480,
  icons: {
    favicon: "/favicon.ico",
    favicon32: "/brand/icons/favicon-32.png",
    apple: "/brand/icons/apple-touch-icon.png",
    icon192: "/brand/icons/icon-192.png",
    icon512: "/brand/icons/icon-512.png",
  },
} as const;

/**
 * Paleta oficial, extraída do logo (`public/brand/logo.png`).
 *
 * Fonte única: `tailwind.config.js` (`primary`, `secondary`, `legis`) e as
 * CSS variables de `src/app/globals.css` repetem estes valores, e
 * `brand-palette.test.ts` falha se divergirem.
 *
 * Contraste (WCAG): o dourado `gold` passa sobre o azul-marinho (5,8:1), mas
 * NÃO sobre branco (2,4:1). Texto, link e anel de foco dourados em fundo
 * claro usam `goldDark` (4,9:1).
 */
export const BRAND_COLORS = {
  /** Azul-marinho principal ("Legis", pórtico): primário, sidebar, botões. */
  navy: "#0F2A5A",
  /** Hover do primário: levemente mais claro que `navy`. */
  navyHover: "#1A3D7A",
  /** Variação mais escura (pressionado). */
  navyDark: "#0A1E42",
  /** Azul do escudo: secundário, links, degradês. */
  blue: "#1D4E89",
  /** Dourado ("Pro", balança): destaque e CTA sobre fundo escuro. */
  gold: "#C9A227",
  /** Dourado claro: hover/realce sobre fundo escuro. */
  goldLight: "#E3C766",
  /** Dourado escuro: texto, link e foco dourados sobre fundo claro. */
  goldDark: "#8A6D12",
  /** Verde do escudo: sucesso e detalhes pontuais. */
  green: "#1E7A3C",
  /** Fundo claro das telas. */
  canvas: "#F7F8FA",
  /** Texto principal. */
  ink: "#0F2A5A",
  /** Texto secundário. */
  muted: "#5B6B82",
  /** Texto secundário sobre o azul-marinho (7,9:1). */
  mist: "#B9C4D6",
} as const;

export type BrandColor = keyof typeof BRAND_COLORS;
