import type { Metadata } from "next";
import { env } from "@/config/env";

/**
 * Metadados da tela de login (a página é client component e não exporta
 * `metadata`). O canonical é relativo: o `metadataBase` do layout raiz o
 * completa com a URL pública (APP_URL/SITE_URL em runtime, ou
 * NEXT_PUBLIC_SITE_URL do build; em produção nunca cai em 127.0.0.1).
 */
export const metadata: Metadata = {
  title: "Entrar",
  alternates: {
    canonical: "/painel/login",
    // Repete o do layout raiz: `alternates` de um segmento substitui o do pai.
    languages: { "pt-BR": env.SITE_URL, "x-default": env.SITE_URL },
  },
};

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
