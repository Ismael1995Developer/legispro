/**
 * Link vindo da LeadForge só vale se for caminho do PRÓPRIO painel (Feature-052.4):
 * sem esquema, sem host, sem "//". Qualquer outra coisa vira texto sem link.
 */
export function safePanelHref(href: string): string | null {
  return /^\/painel\/[A-Za-z0-9/_-]*$/.test(href) && !href.includes("//")
    ? href
    : null;
}
