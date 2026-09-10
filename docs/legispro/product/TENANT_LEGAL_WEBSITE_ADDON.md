# Tenant Legal Website Add-on — proposta de arquitetura (DECOUPLE-09)

> **Este documento é só arquitetura/proposta.** Nada aqui foi implementado nesta fase (LEGISPRO-DECOUPLE-01) — o objetivo é registrar, enquanto a memória do que existia está fresca, quais capacidades do antigo site institucional da Karine Paulino Advocacia são genuinamente reutilizáveis como um futuro produto opcional ("cada tenant pode ter seu próprio site público"), distinguindo isso do conteúdo específico dela que foi removido em `docs/legispro/decoupling/KARINE_SITE_REMOVAL_REPORT.md`.

## Por que este documento existe

O LegisPro nasceu do código do site institucional de um único escritório. Ao separar os dois (`ADR-0007-karine-site-separation.md`), ficou claro que boa parte da engenharia por trás daquele site — não o conteúdo, a ENGENHARIA — é exatamente o tipo de funcionalidade que um SaaS jurídico multi-tenant deveria oferecer como produto: "seu escritório, seu site público, gerenciado dentro do LegisPro". Documentar isso agora evita duas coisas ruins: (1) perder o conhecimento de como aquele código funcionava, e (2) uma futura reconstrução ingênua que reintroduz os mesmos problemas desta fase (identidade hardcoded, sem tenant scoping).

## Componentes reutilizáveis identificados (Categoria D do inventário)

| Componente                               | Onde estava                                                                                | Estado hoje                              | O que já é reaproveitável                                                                                                                                                                                               |
| ---------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Motor de blog**                        | `src/lib/blog.ts`, `src/components/BlogSidebar.tsx`                                        | Preservado, sem rota pública no momento  | CRUD via `Post`/Prisma, slugify, cálculo de tempo de leitura, posts relacionados por categoria — já é código genérico, só falta rota + `Post.tenantId`.                                                                 |
| **Captura de lead + agendamento**        | `src/lib/tenant/public-resolution.ts`, `api/website/booking`, `Booking`/`Lead`/`LeadEvent` | Ativo, já tenant-aware                   | Resolução de tenant por domínio (`Tenant.branding.domains`), rate limit por IP, anti-fraude no e-mail — pronto para reuso, só precisa de UI pública de novo.                                                            |
| **Contato genérico**                     | `api/contact/route.ts`, `ContactForm.tsx`                                                  | Preservado, sem rota consumidora         | SMTP + rate limit + BUG-018/019 (falha na auto-resposta não derruba o envio à equipe) já resolvidos.                                                                                                                    |
| **Sistema de placeholders de documento** | `src/lib/documentos/variables.ts`, `render.ts`                                             | Ativo (painel)                           | Mesmo vocabulário (`{{nome_escritorio}}` etc.) poderia alimentar textos de página institucional, não só documentos jurídicos.                                                                                           |
| **Gerador de página local-SEO**          | `components/pages/CidadeTemplate.tsx` (removido — só o padrão, não o código)               | Removido (conteúdo específico da Karine) | O PADRÃO (uma página por cidade atendida, com FAQ/schema local) é válido para qualquer escritório com atuação regional — reconstruir do zero, não recuperar o arquivo removido (tinha texto/dados da Karine embutidos). |
| **3 geradores de metadata redundantes**  | `SEO.tsx`, `PageMeta.tsx`, `SocialMetaTags.tsx` (removidos)                                | Removidos                                | Existiam 3 formas paralelas de gerar `<meta>`/OpenGraph/Twitter, cada uma com sua própria cópia da identidade — a lição, não o código, é reaproveitável: **um único gerador de metadata por tenant**, nunca 3.          |

## Proposta de arquitetura (alto nível, não implementada)

1. **Origem da identidade**: `Tenant.branding` (nome, logo, cores, redes sociais) e `Tenant.contact` (telefone, WhatsApp, e-mail, endereço, OAB) — campos `Json?` que já existem no schema (Fase 1F/1.2, ver `DATABASE_SITE_REVIEW.md`). Todo componente do add-on lê daqui, nunca de um config compilado.
2. **Ativação por tenant**: um flag (`Tenant.publicWebsiteEnabled` ou equivalente) decide se `/` naquele domínio serve o painel (comportamento atual, redirect para login) ou o site institucional do tenant. Domínio próprio por tenant já tem precedente em `Tenant.branding.domains` (usado por `resolvePublicTenant`).
3. **Rotas dinâmicas por tenant**, não uma rota por cliente: `src/app/(site)/[...]` resolvendo o tenant pelo host, reaproveitando `resolvePublicTenant` (já existe) em vez de gerar código novo por escritório.
4. **Conteúdo institucional (sobre, áreas de atuação, blog) como dados do tenant**, não arquivo de código — o erro desta fase (identidade em `.ts`/`.tsx` hardcoded) não deve se repetir num add-on que por definição serve múltiplos escritórios.
5. **Metadata unificada**: um único módulo `generateTenantMetadata(tenant)` substituindo os 3 geradores antigos, alimentado por `Tenant.branding`/`Tenant.contact`.

## Explicitamente fora do escopo desta fase

- Nenhum código deste documento foi escrito.
- Nenhuma migração de schema (o flag de ativação, se adotado, é trabalho futuro).
- Nenhuma decisão de UI/design — só arquitetura de dados e reuso de engine.
- A decisão de SE este add-on deve existir como produto pago/opcional é de negócio, não técnica — este documento só garante que, se a decisão for "sim", o caminho técnico e o conhecimento do que já existia não se perdem.
