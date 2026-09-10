# Karine Site Inventory — LEGISPRO-DECOUPLE-01

> **Mapeamento completo antes de qualquer remoção**, conforme exigido pela fase. Metodologia: 3 buscas exaustivas em paralelo (marketing/rotas/componentes; SEO+metadata+camada de dados; assets+docs+env+testes) + verificação direta de cada ponto crítico antes de classificar. Escopo: só o repositório `Ismael1995Developer/legispro`. `website-juridico-karine` e a produção real da Karine **nunca foram tocados nem lidos** nesta investigação.

## Legenda de classificação

**A** = KARINE_SPECIFIC_REMOVE · **B** = GENERIC_SAAS_KEEP · **C** = GENERICIZE · **D** = FUTURE_TENANT_WEBSITE_ADDON · **E** = DATA_SCHEMA_REVIEW

---

## Achados críticos (além de branding visual — DECOUPLE-SEC-01/02, DECOUPLE-DOC-01)

### 1. Credenciais e identificadores hardcoded — `src/config/env.ts`

Auditoria de padrões de segredo (`AIza`, `sk-`, `Bearer`, `api_key`, `publicKey`, webhook), valores sempre mascarados:

| Arquivo                                        | Linha aprox. | Tipo                            | Classificação                                                                                           | Ação                                                                                                                                                                    |
| ---------------------------------------------- | ------------ | ------------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/config/env.ts`                            | 10           | Chave de API Google (`AIza...`) | **CREDENTIAL_REAL**                                                                                     | Remover fallback hardcoded → `\|\| ""`. **`CREDENTIAL_ROTATION_REQUIRED = YES`** — rotação no Google Cloud Console é ação externa, fora deste repositório e desta fase. |
| `src/lib/formHandler.ts`                       | 22           | Webhook Make.com                | **CREDENTIAL_LIKELY_REAL** (a URL funciona como bearer token — quem a possui pode disparar a automação) | Arquivo morto (zero imports em todo `src/`) → remover inteiro                                                                                                           |
| `src/lib/formHandler.ts`                       | 67           | Chave pública EmailJS           | **PUBLIC_KEY_BY_DESIGN**, ainda ligada a conta/quota real                                               | Mesmo arquivo, mesma ação                                                                                                                                               |
| `src/lib/logging/logger.test.ts:45`            | 45           | `"Bearer abc123"`               | **NOT_A_CREDENTIAL** — fixture de teste da própria redação de log                                       | Nenhuma                                                                                                                                                                 |
| `src/lib/logging/logger.ts:48`, `redact.ts:28` | 48/28        | Literal `"api_key"`             | **NOT_A_CREDENTIAL** — nome de campo na lista de redaction                                              | Nenhuma                                                                                                                                                                 |

Distinção identificador público vs. credencial (`src/config/env.ts`, por exigência explícita — não classificar automaticamente todo ID como segredo):

| Campo                              | Classificação                     | Por quê                                                                          | Ação                                                                                                              |
| ---------------------------------- | --------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `GOOGLE_BUSINESS_PROFILE_API_KEY`  | **CREDENTIAL**                    | Concede acesso a API, cobrável/limitável por cota                                | `\|\| ""`, fail-safe (funcionalidade que a usa deve pular/no-op quando ausente, nunca lançar)                     |
| `GA_ID` / `GA_ID_2`                | **PUBLIC_IDENTIFIER**             | Measurement ID do GA vai embutido no JS client-side, visível por `view-source`   | Ainda específico da Karine (propriedade real dela) — remover default hardcoded, mas não é vazamento de credencial |
| `FB_PIXEL_ID`                      | **PUBLIC_IDENTIFIER**             | Mesmo raciocínio — visível no HTML da página                                     | Idem                                                                                                              |
| `GOOGLE_SITE_VERIFICATION`         | **PUBLIC_IDENTIFIER**             | Feito para ser publicado (meta tag/DNS) provando posse do domínio; não é segredo | Idem — mas específico de uma propriedade, sem sentido como default global                                         |
| `GOOGLE_MAPS_API_KEY`, `GA_ADS_ID` | Já seguro                         | Já `\|\| ""`                                                                     | Nenhuma ação necessária                                                                                           |
| `SITE_URL`                         | **PUBLIC_IDENTIFIER**, específico | Fallback hardcoded para o domínio da Karine                                      | Remover default                                                                                                   |

### 2. `/api/lawyers` — bug real de cross-tenant (DECOUPLE-SEC-02)

`src/app/api/lawyers/route.ts` já resolve corretamente o tenant para a **lista de advogados** (`resolvePublicTenant(request)` + `tenantMemberships.some({tenantId: tenant.tenantId})`), mas devolve, para **qualquer tenant**, os mesmos `phone`/`whatsapp`/`oab_number`/`oab_state` fixos de `LAWYER_CONFIG` (linhas 71-74) e as mesmas 3 `FIRM_SPECIALIZATIONS` hardcoded (linhas 15-43) — um segundo tenant real veria o telefone/WhatsApp/OAB da Karine nos dados dos **seus próprios** advogados.

**Classificação: SECURITY + MULTI_TENANT BUG.** Correção nesta fase: como a página pública que consome essa API (`/agendamento`) está sendo removida do domínio do LegisPro (ver §"Root do LegisPro" no plano de migração), a rota deixa de ser exposta publicamente — mas o código é corrigido mesmo assim (nunca usar Karine como fallback global; ausência de dado retorna `null`, nunca um valor de outro tenant) e ganha teste explícito com dois tenants provando que um nunca recebe contato do outro.

### 3. Templates jurídicos globais — mapeamento completo (DECOUPLE-DOC-01)

**Schema**: `DocumentTemplate.tenantId` é `String?` (nullable) — o schema já é tenant-aware, igual a todo o resto pós Fase 1.1.

**Seed**: `prisma/seed-document-templates.json` — 3 dos 5 templates (Procuração, Contrato de Honorários ×3: Trabalhista/Cível/Criminal) têm o corpo do documento com a identidade completa da Karine em texto literal ("KARINE ALVES PAULINO, advogada, inscrita na OAB/RS 137.760, com escritório... Rua Marquês do Herval, 1439... (54) 99214-3922... advkarinecorreia@gmail.com"), em vez de usar o sistema de placeholders `{{}}` já definido em `src/lib/documentos/variables.ts`.

**Boot**: `scripts/init-db.js:73-97` — roda em todo boot de container. `prisma.documentTemplate.create({ data: { name, type, area, content, variables, category, isActive, createdById } })` — **`tenantId` nunca é definido**, toda linha criada por este script fica com `tenantId: null`. Checagem de idempotência é só por `name` (`where: { name: t.name }`), global, não por tenant.

**Alcance real (verificado, não assumido)**: as funções reais do repositório (`src/lib/documentos/template-repository.ts`) filtram por igualdade estrita `where: { id, tenantId }` — uma linha com `tenantId: null` **nunca é retornada** para um tenant real por esse caminho (tenant real ≠ `null`). Uma função (`document-repository.ts:130-134`, `generateDocument`) tem uma condição `tenantId ? {...} : {id}` que **exporia** a linha órfã se chamada sem tenant — mas o único call site real (`src/app/api/painel/documentos/route.ts:60-64`) sempre resolve um `tenant.tenantId` válido via `requireTenantPermission` antes de chamar. **Conclusão honesta**: hoje isso é dado órfão/morto, não um vazamento cross-tenant ativo — mas é exatamente o tipo de "default global com identidade da Karine" que a fase pede para eliminar, e a assinatura opcional de `tenantId` nessa função é uma fragilidade latente que vale endurecer.

**Objetivo desta fase (executado)**: reescrever o `content` dos 3 templates em `seed-document-templates.json` usando `{{nome_advogado}}`/`{{oab}}`/`{{endereco_escritorio}}`/`{{telefone_escritorio}}`/`{{email_escritorio}}` (vocabulário já existente em `variables.ts`) — impede que qualquer boot futuro (novo tenant, novo ambiente) crie conteúdo com identidade da Karine. **Não corrige** linhas já existentes em bancos já inicializados (preservação de registro exigida) — documentado como pendência de data-fix futuro, não executado sem aprovação explícita. `document-repository.ts:130-134` — tornar `tenantId` obrigatório (não opcional) nessa assinatura, endurecendo a fragilidade latente mesmo sem uso ativo hoje.

### 4. Painel real com "Sistema Karine Paulino" — 11 páginas (DECOUPLE-BRAND-02)

`src/app/painel/(protected)/{lembretes,atualizacoes,contratos/novo,financeiro/rentabilidade,acordos,acordos/novo,acordos/[id],acoes,acoes/novo,acoes/[id],acoes/[id]/editar}/page.tsx` — cada um define seu próprio `export const metadata = { title: "X | Sistema Karine Paulino" }`. **Não existe** metadata centralizada no layout do painel que já resolveria isso automaticamente — cada página duplica a string. Correção: um valor de título compartilhado (constante única, ex. `export const PANEL_TITLE_SUFFIX = "LegisPro"`) importado pelas 11 páginas, em vez de 11 strings hardcoded independentes — reduz de 11 pontos de manutenção para 1, e evita repetir o mesmo tipo de duplicação que já causou o problema (ver achado §8 abaixo, três fontes de NAP independentes).

### 5. `public/_remover/` — auditoria de referência (DECOUPLE-CLEAN-01)

41 arquivos sob `public/_remover/` (imagens: variantes de logo, fotos, selos de segurança). Auditado — grep por `_remover` em todo `src/`, `docs/`, configs: **zero referências** de import, `<Image src>`, CSS `url()`, metadata ou teste. O prefixo `_remover` no próprio nome do diretório já sinalizava intenção de remoção por uma sessão anterior, nunca executada. **Confirmado órfão — remoção segura.**

### 6. `Tenant.branding`/`Tenant.contact` — já existem, não usados (DECOUPLE-TENANT-01)

```prisma
model Tenant {
  ...
  // Branding/contato — hoje hardcoded em src/config/lawyer.ts (LAWYER_CONFIG);
  // este campo é o destino da migração de identidade quando ela acontecer
  // (Fase 1F/1.2 — NÃO migrado ainda, este campo só existe no schema).
  branding Json?
  contact  Json?
```

O próprio schema já documenta a decisão futura (Fase 1F/1.2). **Esta fase não implementa essa migração** — seria feature nova (resolver identidade por tenant em runtime), fora do escopo de "decouple". O que esta fase faz: parar de usar os dados reais da Karine como _default compilado_ em `src/config/lawyer.ts`/`src/lib/documentos/office.ts` (troca para placeholders neutros, nunca dado pessoal dela), deixando `Tenant.branding`/`Tenant.contact` exatamente como estão — prontos, não usados, documentados como lacuna futura. Nenhum tenant novo herda automaticamente qualquer dado pessoal ou profissional da Karine.

### 7. Três (quatro) fontes independentes da mesma identidade (NAP)

`src/config/lawyer.ts` (`LAWYER_CONFIG`), `src/lib/documentos/office.ts` (`OFFICE`), `src/lib/structured-data.ts` (`organizationData`/`personData`/`localBusinessData`), e parcialmente `src/lib/email/mailer.ts` (`OFFICE_EMAIL`, `fromName` fallback) — cada uma mantida à mão, já com inconsistências reais encontradas entre elas (número de WhatsApp diferente em 3 páginas de previdenciário/penal; e-mail de contato diferente no 404 vs. resto do site; handles de rede social diferentes entre `SEO.tsx` e `Footer.tsx`). Evidência concreta de por que consolidar/generalizar é necessário, não só estético.

---

## A — KARINE_SPECIFIC_REMOVE

**Rotas** (`src/app/`, fora de `/painel`): `page.tsx` (home), `quem-somos/**`, `contato/page.tsx`, `agendamento/page.tsx`+`layout.tsx` (só o wrapper da página — motor de agendamento é C/B), `alerta-de-golpes/page.tsx`, `direito-trabalhista/page.tsx`, `servicos/**` (~28 arquivos — metadata é A, corpo genérico é C), `atuacao/**` (11 páginas de cidade), `politicas/**` (7 arquivos), `not-found.tsx` (conteúdo Karine — mantém 404 genérico).

**Componentes**: `Header.tsx`, `Footer.tsx`, `Hero.tsx`, `CidadesAtuacao.tsx`, `VirtualSecretary.tsx`, `ExperienceCalculator.tsx` (export `KarinePaulinoExperience`, não usado — confirmar e remover), `ExperienceDisplay.tsx`, `components/pages/CidadeTemplate.tsx` (conteúdo — motor é D), `components/booking/BookingConfirmation.tsx` (morto, não importado), `structured-data/OrganizationSchema.tsx`, `structured-data/LocalBusinessSchema.tsx`, `StructuredData.tsx`, `GoogleBusinessProfile.tsx`, `SEO.tsx`, `PageMeta.tsx`, `SocialMetaTags.tsx`, `src/lib/seo-metadata.ts`, `src/lib/structured-data.ts`, `src/hooks/useSocialMeta.ts`, seções de `quem-somos/sections/*` com conteúdo específico (AboutSection, HeroSection, WhyChooseUsSection).

**Assets**: `public/_remover/**` (41 arquivos, confirmado órfão), `public/images/logokarinepaulino.svg`, `logo-tranparente-e-circular.webp`, `foto-karine-home-page.{jpeg,webp}`, `foto-aboout-hero.webp`, `videos/Advogada karine paulino.mp4`, `images/social-*-1200x630.webp` (4 arquivos), `images/jpg e png/*`, `public/google-site-verification.html`, `public/BingSiteAuth.xml`, `public/browserconfig.xml`.

**Config/dados**: `src/lib/formHandler.ts` (morto + vaza credencial), 11 títulos "Sistema Karine Paulino" no painel real, metadata do `src/app/layout.tsx` (bloco Karine + `<GoogleBusinessProfile/>`/`<OrganizationSchema/>` renderizados sem condicional).

## B — GENERIC_SAAS_KEEP

`Layout.tsx`, `ConditionalLayout.tsx`, `MobileHeader.tsx`/`MobileMenu.tsx`, `Breadcrumbs.tsx`, motor de blog (`blog/page.tsx`, `BlogClient.tsx`, `[slug]/page.tsx` estrutura, `BlogSidebar.tsx`), motor de agendamento (`AgendamentoComponent.tsx`, `LawyerSelector.tsx`, `BookingForm.tsx`, `CalendarPicker`/`TimeSlotPicker` — já resolvem tenant corretamente), `middleware.ts`, modelos `Booking`/`Lead`/`LeadEvent`/`LeadNote` (já tenant-scoped), `DocumentTemplate` schema + `variables.ts`.

## C — GENERICIZE

`src/config/lawyer.ts`, `src/lib/documentos/office.ts`, `src/config/env.ts` (defaults → vazio), `src/lib/email/mailer.ts`, `src/lib/agenda/notify.ts`+`reminder-repository.ts` (cor/assinatura hardcoded), `src/app/api/{contact,website/booking,painel/agendamentos/[id]}/route.ts` (texto/assinatura hardcoded — recipient já é env-driven), `src/app/api/lawyers/route.ts` (bug cross-tenant, §2 acima), `src/lib/documentos/variables.ts` (exemplos), `prisma/seed-document-templates.json` (corpo → placeholders), `src/lib/dados/workbook.ts`+`rentabilidade/export.ts` ("Sistema Karine Paulino" → "LegisPro"), `src/lib/tags/validation.ts` (cor default), `src/lib/blog.ts:60`, `public/manifest.json`, `next-sitemap.config.js`, `public/robots.txt`, `WhatsAppButton.tsx` (remove default hardcoded), painel: 11 títulos → constante única.

## D — FUTURE_TENANT_WEBSITE_ADDON

Motor de blog, motor de agendamento/lead-capture, sistema de placeholders `{{}}` de documento, padrão de `CidadeTemplate.tsx` (gerador de página local-SEO), consolidação dos 3 geradores de metadata em 1 padrão reutilizável — ver `docs/legispro/product/TENANT_LEGAL_WEBSITE_ADDON.md`.

## E — DATA_SCHEMA_REVIEW (sem alteração de schema nesta fase)

`Post` (sem `tenantId` — blog global), `Booking`/`Lead`/`LeadEvent`/`LeadNote` (tenantId nullable, já ok), `Tenant.branding`/`Tenant.contact` (existem, não usados — Fase 1F/1.2), `Setting` (KV genérico — pode conter o OAB real da Karine como **dado**, via chave `djen_oab_numero`; dado, não schema, não tocado). Detalhe em `docs/legispro/decoupling/DATABASE_SITE_REVIEW.md`.

## Decisão — root `/` do LegisPro

Preferência do plano: `/` não-autenticado → redirect para `/painel/login`. Com ~50 rotas de marketing removidas, não sobra nada para `/` renderizar de qualquer forma — redirect é a opção mais simples e honesta (nenhuma landing page prometida e meio-construída). Executado como `redirect()` server-side no `page.tsx` raiz.
