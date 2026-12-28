import {
  CANONICAL_SENTENCE,
  whatsappDemoUrl,
} from "@/components/landing/content";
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
- Teste grátis: o cadastro não pede cartão nem gera cobrança. Os dias do período gratuito vigente aparecem na página inicial.

## Funcionalidades

- [Publicações pela OAB](${base}/funcionalidades/monitoramento-publicacoes-oab): publicações, intimações e comunicações judiciais das fontes oficiais disponíveis, ligadas ao processo pelo número CNJ. A consulta ao DJEN está incluída em todos os planos; o monitoramento jurídico avançado, em alguns.
- [Controle de prazos](${base}/funcionalidades/controle-de-prazos-juridicos): agenda com prazos, audiências, responsáveis e lembretes. O advogado confere e registra cada prazo.
- [Para advogados autônomos](${base}/para-advogados-autonomos): processos, clientes e honorários de quem advoga sozinho.
- Clientes, documentos e financeiro do escritório.

## Contato

- Demonstração pelo WhatsApp: ${whatsappDemoUrl()}
- Entrar: ${base}/painel/login
`;
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
