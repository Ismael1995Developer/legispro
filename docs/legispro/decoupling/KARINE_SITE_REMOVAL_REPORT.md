# Karine Site Removal Report — LEGISPRO-DECOUPLE-01

> Relatório final da separação do site institucional da Karine Paulino Advocacia do runtime do LegisPro. Ver `KARINE_SITE_INVENTORY.md` (mapeamento e classificação A–E, feito ANTES de qualquer remoção), `DATABASE_SITE_REVIEW.md` (schema) e `ADR-0007-karine-site-separation.md` (decisão). Branch `feat/legispro-remove-karine-site`, base `main`@`8bd2c25` (PR #9 já mergeada).

## Resumo

| Métrica                          | Valor                                                    |
| ---------------------------------- | ----------------------------------------------------------- |
| Commits nesta fase                 | 9                                                            |
| Arquivos removidos                 | 177                                                          |
| Arquivos criados                   | 8 (4 código/teste + 4 documentação)                          |
| Arquivos modificados                | ~41                                                          |
| Linhas líquidas                    | +787 / −26.906                                               |
| `website-juridico-karine` (repo)   | **Nunca acessado**                                           |
| Produção real da Karine            | **Nunca tocada** (containers, DB, volumes, NPM, Cloudflare)  |
| Migração de banco                  | **Nenhuma**                                                   |
| Linha de dado existente apagada    | **Nenhuma**                                                   |

## 1. Páginas/rotas removidas (~90 arquivos)

Todas as rotas institucionais/marketing sob `src/app/` (fora de `/painel`): `servicos/**` (28), `atuacao/**` (11 páginas de cidade), `politicas/**` (7), `quem-somos/**`, `contato/`, `alerta-de-golpes/`, `direito-trabalhista/`, `agendamento/` (só a página — o motor `BookingForm`/`LawyerSelector` já tenant-aware foi mantido, ver §3), `blog/` (rota — o motor de dados `src/lib/blog.ts` e `BlogSidebar.tsx` foram preservados, ver §4). `src/app/page.tsx` (raiz) virou um `redirect("/painel/login")` de 2 linhas. `src/app/not-found.tsx` virou um 404 genérico sem nenhuma referência à Karine.

## 2. Componentes/libs removidos por rastreamento de imports (~55 arquivos)

Confirmados órfãos (zero importers em todo `src/`, verificado antes de cada remoção, cascata re-verificada a cada camada removida):

- **Chrome de site institucional**: `Header.tsx`, `Footer.tsx`, `Layout.tsx`, `ConditionalLayout.tsx` (continha o NAP completo da Karine — nome, telefone, WhatsApp, e-mail, endereço, OAB, CNPJ, redes sociais — e links para rotas já removidas). `MobileHeader.tsx`, `MobileMenu.tsx`, `MeidasSecurity.tsx`, `CookieManager.tsx`, `DeveloperBanner.tsx`, `ExperienceDisplay.tsx`, `src/hooks/useExperienceCalculation.ts`, `src/lib/appointment-button-texts.ts`.
- **SEO/structured data duplicados**: `SEO.tsx`, `PageMeta.tsx`, `SocialMetaTags.tsx`, `Breadcrumbs.tsx`, `StructuredData.tsx`, `GoogleBusinessProfile.tsx`, `structured-data/OrganizationSchema.tsx`, `structured-data/LocalBusinessSchema.tsx`, `src/lib/structured-data.ts`, `src/lib/seo-metadata.ts`, `src/hooks/useSocialMeta.ts` — 3 geradores de metadata paralelos e independentes (achado #7 do inventário: inconsistências reais entre eles, ex. WhatsApp diferente em páginas diferentes).
- **Marketing/conteúdo**: `Hero.tsx`, `FAQ.tsx`, `ServiceCard.tsx` + `ui/buttons.ts` (barrel) + `AgendarConsultaButton.tsx`/`NossosServicosButton.tsx`/`CTASaibaMais.tsx`/`WhatsAppButton.tsx` (tinha o WhatsApp pessoal da Karine hardcoded como default do componente), `ExperienceCalculator.tsx`, `components/pages/CidadeTemplate.tsx`, `components/booking/BookingConfirmation.tsx`, `components/sections/*` (12 arquivos — Stats/About/CTA/Services/CidadesAtuacao/etc.), `VirtualSecretary.tsx` + `VirtualSecretaryClient.tsx` (chatbot de captação apontando para a rota `/agendamento` já removida) + `src/data/virtual-secretary-responses.ts`.
- **Conteúdo (não motor)**: `src/content/posts/*.mdx` (7 posts de blog assinados pela Karine) + `src/lib/mdx.ts` (motor de leitura desses arquivos, também órfão) + `src/data/faq-seo.ts` + `src/data/faqs-cidades.ts` (FAQ e conteúdo por cidade específicos dela) + `src/data/depoimentos.ts` (depoimentos de clientes).
- **Outros**: `src/lib/formHandler.ts` (morto, continha um webhook Make.com e uma chave pública EmailJS — ambos potencialmente ligados a conta/quota real), `src/lib/bundle-optimization.ts` (barrel de lazy-load 100% órfão após as remoções acima).

## 3. Preservado como infraestrutura genérica (Categoria B)

`middleware.ts`, `BookingForm.tsx`/`LawyerSelector.tsx`/`CalendarPicker`/`TimeSlotPicker` (motor de agendamento — já resolve tenant corretamente), modelos `Booking`/`Lead`/`LeadEvent`/`LeadNote` (já tenant-scoped), `DocumentTemplate` schema + `src/lib/documentos/variables.ts`.

## 4. Preservado para add-on futuro (Categoria D)

`src/lib/blog.ts` + `BlogSidebar.tsx` (motor de blog, sem rota pública agora), `src/app/api/contact/route.ts` + `ContactForm.tsx` (contato genérico, sem rota consumidora agora). Ambos deliberadamente **não removidos** apesar de zero uso ativo no momento — ver `docs/legispro/product/TENANT_LEGAL_WEBSITE_ADDON.md` para a proposta de reaproveitamento.

## 5. Bugs de segurança/multi-tenancy corrigidos (não eram "conteúdo de marketing")

1. **`src/config/env.ts`** — `GOOGLE_BUSINESS_PROFILE_API_KEY` com uma chave real do Google hardcoded como fallback, nunca sequer lida em nenhum lugar do código. Removida por completo. `CREDENTIAL_ROTATION_REQUIRED = YES` (rotação no Google Cloud Console é ação externa, não feita aqui). `GA_ID`/`GA_ID_2`/`FB_PIXEL_ID`/`GOOGLE_SITE_VERIFICATION`/`SITE_URL` — defaults hardcoded específicos da Karine removidos (identificadores públicos, não segredos, mas não fazem sentido como padrão global do LegisPro).
2. **`src/app/api/lawyers/route.ts`** — resolvia o tenant corretamente para listar advogados, mas devolvia `phone`/`whatsapp`/`oab_number`/`oab_state` fixos de `LAWYER_CONFIG` (dados pessoais da Karine) para **qualquer tenant**. Corrigido: `phone` vem do próprio `User`; os demais campos (sem coluna própria ainda) retornam `null`. Teste novo (`route.test.ts`) prova, com dois tenants, que um nunca recebe o dado do outro.
3. **`src/lib/email/mailer.ts` (`OFFICE_EMAIL`) e `api/website/booking/route.ts` (`FIXED_COPY_EMAIL`)** — ambos tinham o Gmail **pessoal** da Karine como fallback de destinatário de notificação. Sem `BOOKING_NOTIFY_EMAIL` configurado, dados de cliente (nome/telefone/CPF/descrição do caso) de **qualquer tenant** iriam parar na caixa pessoal dela. Sem fallback agora; lista de destinatários vazia é tratada explicitamente.
4. **`src/lib/documentos/office.ts`** — NAP completo da Karine usado em PDFs, nas variáveis de template e como OAB padrão do DJEN (`src/lib/djen/client.ts`) — todo tenant sem OAB própria configurada buscava, silenciosamente, as publicações judiciais REAIS dela. Convertido para configuração de ambiente (`OFFICE_*`), vazio por padrão.
5. **`prisma/seed-document-templates.json`** — 3 dos 5 templates padrão (Procuração, Contratos de Honorários) tinham o corpo do documento com a identidade completa da Karine em texto literal, semeados globalmente a cada boot (`scripts/init-db.js`). Reescritos com as variáveis `{{}}` já existentes no motor (`nome_advogado`/`oab`/`endereco_escritorio`/etc.), preenchidas a partir de `OFFICE` em tempo de render. Novo teste (`seed-templates.test.ts`) trava esse conteúdo contra reaparecimento da identidade dela.
6. **`src/config/lawyer.ts`** — mesma conversão para env, consumido pelos 3 templates de e-mail de agendamento, que agora degradam campo a campo (sem WhatsApp configurado → botão não aparece; sem OAB → linha de assinatura não aparece) em vez de mostrar a identidade dela.
7. **`src/lib/documentos/document-repository.ts`** — `generateDocument()` tinha `tenantId: string | null` com um branch sem tenant que exporia linhas globais (`tenantId: null`) se algum dia chamado sem tenant; nunca exercitado na prática (único caller real sempre resolve tenant antes), mas endurecido: `tenantId` agora obrigatório, TypeScript recusa em compilação qualquer chamada futura sem tenant.

## 6. Branding removido do runtime real (não só marketing)

- **`src/app/layout.tsx`** (aplicado a TODA rota, inclusive `/painel/**`) — perdeu title/keywords/OpenGraph/Twitter/verificação Bing específicos da Karine, o tema `#8B0000` nas meta tags, e os componentes de structured data/GoogleBusinessProfile renderizados sem condicional em toda página. `robots` passou a `index:false, follow:false` (decisão registrada: a app não tem mais conteúdo público de marketing para indexar — não é uma mudança de política de indexação reservada para revisão futura, é reconhecer que não há mais nada a indexar).
- **11 (na prática 13) páginas do painel real** com `title: "X | Sistema Karine Paulino"` — trocadas para `"X | LegisPro"`.
- **`PanelShell.tsx`** — marca da sidebar ("KP"/"Karine Paulino") e aria-label trocados para "LP"/"LegisPro"; chave de localStorage renomeada (`karine-panel-...` → `legispro-panel-...`).
- **`public/manifest.json`**, **`next-sitemap.config.js`**, **`public/robots.txt`** — genericizados; removidos `public/google-site-verification.html`, `public/BingSiteAuth.xml`, `public/browserconfig.xml` (verificação/config específicos da propriedade dela).
- **`public/_remover/`** (41 arquivos) — auditado (grep exaustivo, zero referências em todo `src/`/`docs/`/config/testes) e removido, confirmando a intenção já sinalizada pelo próprio nome do diretório.

## 7. Deliberadamente NÃO alterado nesta fase

- **`src/app/globals.css`** (`--brand-primary: #8B0000`) e qualquer lugar que já use `bg-primary`/`text-primary` (tema atual de TODO o app) — existe uma cor candidata documentada (`#14345A`), mas migrar as ~45 telas reais é explicitamente fora do escopo desta fase. Os poucos e-mails HTML isolados (não acoplados ao tema Tailwind do app) que tiveram a cor trocada para o candidato são exceção deliberada, documentada caso a caso nos commits.
- **`Tenant.branding`/`Tenant.contact`** — campos já existem, decisão de wiring é Fase 1F/1.2.
- **`X-Robots-Tag: noindex, nofollow, noarchive`** — não encontrado em lugar nenhum do código (`next.config.ts`, middleware, ou qualquer header) via busca exaustiva. Não havia nada para preservar; registrado aqui como achado factual, não assumido.
- **Nenhuma migração de banco. Nenhum dado existente apagado.**

## 8. Validação

Ver relatório final da conversa para a saída completa de `npx prisma validate`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`, `npm run build`.
