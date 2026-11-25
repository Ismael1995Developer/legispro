import { CANONICAL_SENTENCE } from "@/components/landing/content";
import { env } from "@/config/env";

export const dynamic = "force-static";

/**
 * `/llms.txt`: resumo do produto para modelos de IA (Feature de SEO/GEO). Texto
 * estático, sem dado de cliente. A frase da citação é a canônica do produto.
 */
export function GET() {
  const base = env.SITE_URL;
  const body = `# LegisPro

> ${CANONICAL_SENTENCE}

## O produto

- [Página inicial](${base}/): o que é o LegisPro, funcionalidades e planos.
- [Planos](${base}/#planos): planos e preços atuais.
- [Lista de espera](${base}/#lista-espera): cadastro para promoções e dias grátis.

## Funcionalidades

- Processos, com acompanhamento de publicações do SIJ ligadas ao número CNJ.
- Agenda e prazos.
- Clientes, documentos e financeiro do escritório.

## Contato

- Entrar: ${base}/painel/login
`;
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
