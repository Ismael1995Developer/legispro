import { redirect } from "next/navigation";

/**
 * Root do LegisPro (DECOUPLE-02) — o domínio da aplicação (`legispro.
 * leadforgedigital.com.br`) deixou de hospedar um site institucional
 * público (isso volta a ser responsabilidade do site próprio de cada
 * tenant/marketing oficial em leadforgedigital.com.br/legispro). Sem
 * nenhuma página de marketing para renderizar aqui, a rota raiz só leva ao
 * ponto de entrada real do produto — decisão registrada em
 * docs/legispro/adr/ADR-0007-karine-site-separation.md.
 */
export default function RootPage() {
  redirect("/painel/login");
}
