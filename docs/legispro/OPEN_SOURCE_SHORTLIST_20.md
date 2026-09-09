# OPEN SOURCE — SHORTLIST DE 20+8 REPOSITÓRIOS PARA O LEGISPRO

> Snapshot de pesquisa original: **08/09/2026** (itens #1-20). Snapshot de extensão: **09/09/2026**, fase OSS-PROD-01 — auditoria de produtividade/workspace jurídico (itens #21-28, tabela própria abaixo). Esta lista prioriza bibliotecas/repositórios que podem acelerar o LegisPro sem substituir a arquitetura própria do produto. **Nenhum item desta lista deve ser instalado apenas por estar aprovado**: antes de cada adoção, confirmar versão, `LICENSE`, `engines`, vulnerabilidades, impacto de bundle/runtime e compatibilidade com a versão atual de Node/Next.js.
>
> **Atualização 09/09/2026 sobre os itens #1, #6, #7 desta lista**: a fase OSS-PROD-01 reauditou `tiptap`/`TanStack Query`/`TanStack Table` em profundidade — ver `docs/legispro/productivity/OSS_PRODUCTIVITY_AUDIT.md` §9-11. Conclusões que **ajustam** (não revertem) as recomendações originais: (a) `tiptap` — confirmado diretamente no README do projeto que existe uma linha comercial real ("Pro Extensions need a valid subscription", Collaboration/Content AI/Tiptap Cloud) — a ressalva já registrada abaixo ("extensões Pro exigem análise comercial separada") está correta e agora é tratada como `REVIEW_REQUIRED` explícito para qualquer coisa além do núcleo MIT; (b) `TanStack Table` — a versão a adotar deve ser **`8.21.3`** (série 8.x madura), não a `9.x` recém-lançada (v9.0.0 estável tem menos de 2 meses no momento desta nota) — reavaliar a v9 mais adiante.

## Regra de uso

O LegisPro é software proprietário da LeadForge Digital. O uso de bibliotecas open source abaixo é permitido apenas respeitando a licença original de cada projeto e mantendo os avisos obrigatórios em `THIRD_PARTY_NOTICES.md`/`THIRD_PARTY_LICENSES.md` quando aplicável.

Não adotar automaticamente projetos GPL-only, AGPL, SSPL, BSL ou source-available com restrições incompatíveis com SaaS fechado. Revalidar a licença no commit/versão efetivamente instalada.

## Shortlist recomendada

| #   | Repositório                           | Área no LegisPro         | Licença observada | Recomendação                                  | Uso proposto                                                                                                                                                                                                                       |
| --- | ------------------------------------- | ------------------------ | ----------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `ueberdosis/tiptap`                   | Documentos jurídicos     | MIT               | **APROVADO — ALTA PRIORIDADE**                | Editor rich-text de contratos/modelos, paleta de variáveis, preview e futura edição inteligente. Usar core open source; extensões Pro exigem análise comercial separada.                                                           |
| 2   | `foliojs/pdfkit`                      | PDF server-side          | MIT               | **APROVADO — ALTA PRIORIDADE**                | Geração de documentos jurídicos com texto pesquisável/selecionável. Forte candidato principal para geração do zero.                                                                                                                |
| 3   | `Hopding/pdf-lib`                     | Manipulação de PDF       | MIT               | **APROVADO COM ADAPTAÇÃO**                    | Preencher, mesclar, modificar e manipular PDFs existentes. Repositório não está arquivado, mas atividade de código é menor que PDFKit; usar para casos que realmente exijam edição/manipulação de PDF.                             |
| 4   | `dolanmiu/docx`                       | Word/DOCX                | MIT               | **APROVADO — ALTA PRIORIDADE**                | Gerar contratos, procurações e outros documentos jurídicos editáveis em Word.                                                                                                                                                      |
| 5   | `sindresorhus/file-type`              | Segurança de upload      | MIT               | **APROVADO — ALTA PRIORIDADE**                | Validar magic bytes reais em uploads; não confiar apenas no MIME enviado pelo navegador.                                                                                                                                           |
| 6   | `TanStack/query`                      | UX / dados do painel     | MIT               | **APROVADO**                                  | Cache, refetch, invalidação e consistência de server state no painel. Introduzir gradualmente por módulo, sem migração big-bang.                                                                                                   |
| 7   | `TanStack/table`                      | Tabelas e drill-down     | MIT               | **APROVADO COM ADAPTAÇÃO**                    | Tabelas avançadas de clientes/processos/financeiro, filtros, sort, paginação e futuros drill-downs. Adotar quando uma tela justificar a complexidade.                                                                              |
| 8   | `mercadopago/sdk-nodejs`              | Billing                  | MIT               | **APROVADO — OBRIGATÓRIO NA FASE DE BILLING** | SDK Node oficial do Mercado Pago para assinaturas, pagamentos e revalidação de eventos/webhooks.                                                                                                                                   |
| 9   | `googleapis/google-api-nodejs-client` | Google Drive/Calendar    | Apache-2.0        | **APROVADO — ALTA PRIORIDADE**                | Reusar o padrão OAuth para Drive e Calendar; base do `StorageProvider` Google Drive.                                                                                                                                               |
| 10  | `lovell/sharp`                        | Imagens / storage / site | Apache-2.0        | **APROVADO**                                  | Otimizar imagens de tenant/site, thumbnails, conversões WebP/AVIF e reduzir consumo de storage/banda.                                                                                                                              |
| 11  | `yeojz/otplib`                        | Segurança / 2FA          | MIT               | **APROVADO — ALTA PRIORIDADE**                | TOTP/HOTP para 2FA. Está ativo e é preferível como primeira POC em relação a bibliotecas antigas de TOTP.                                                                                                                          |
| 12  | `soldair/node-qrcode`                 | Segurança / 2FA          | MIT               | **APROVADO**                                  | Gerar QR Code para pareamento do TOTP em apps autenticadores.                                                                                                                                                                      |
| 13  | `pinojs/pino`                         | Logging                  | MIT               | **APROVADO — ALTA PRIORIDADE**                | Logging estruturado JSON, correlation IDs e base para observabilidade sem espalhar `console.log`. Redigir PII/secrets.                                                                                                             |
| 14  | `timgit/pg-boss`                      | Jobs / automações        | MIT               | **APROVADO COM ADAPTAÇÃO**                    | Filas e jobs persistentes usando o PostgreSQL já existente, evitando Redis no início. Bom candidato para captura processual, e-mails, geração de documentos e jobs de IA.                                                          |
| 15  | `open-telemetry/opentelemetry-js`     | Observabilidade          | Apache-2.0        | **POC FUTURA**                                | Traces/metrics quando o LegisPro tiver múltiplos serviços, jobs e integrações suficientes para justificar correlação distribuída. Não precisa entrar no MVP inicial.                                                               |
| 16  | `resend/react-email`                  | E-mails transacionais    | MIT               | **APROVADO**                                  | Templates React versionados para convites, agenda, cobrança, notificações e assinatura. Pode renderizar HTML para Nodemailer sem obrigar uso do serviço Resend.                                                                    |
| 17  | `openai/openai-node`                  | IA — OpenAI              | Apache-2.0        | **APROVADO COM ADAPTAÇÃO**                    | SDK oficial da OpenAI. Atenção: a versão atual pesquisada (`7.10.0`) declara Node `>=22`; o CI atual do LegisPro usa Node 20. Antes de integrar, alinhar runtime para Node 22/24 ou escolher versão compatível de forma explícita. |
| 18  | `anthropics/anthropic-sdk-typescript` | IA — Anthropic           | MIT               | **APROVADO**                                  | SDK oficial da Anthropic para o `AIProvider`. Documentação atual suporta Node 20 LTS ou superior.                                                                                                                                  |
| 19  | `sindresorhus/p-queue`                | Integrações/API          | MIT               | **APROVADO**                                  | Controle de concorrência para captura por OAB, Google, IA e outras APIs; evita rajadas e facilita respeitar rate limits.                                                                                                           |
| 20  | `sindresorhus/p-retry`                | Integrações/API          | MIT               | **APROVADO**                                  | Retry controlado de operações idempotentes/transitórias. Usar com políticas próprias e nunca repetir operações financeiras/destrutivas sem idempotência garantida.                                                                 |

## Extensão — Produtividade e Workspace Jurídico (OSS-PROD-01, 09/09/2026)

Auditoria completa (versão exata, licença, `engines`, React/Next.js/SSR, bundle, OSV.dev, manutenção, risco de camada comercial) em `docs/legispro/productivity/OSS_PRODUCTIVITY_AUDIT.md`. Especificação de arquitetura por épico em `docs/legispro/productivity/{LEGAL_WORKSPACE_ARCHITECTURE,COMMAND_PALETTE_SPEC,UNIVERSAL_SEARCH_SPEC,QUICK_ACTIONS_SPEC,MY_DAY_PRODUCTIVITY_SPEC,PRODUCTIVITY_ROADMAP}.md`.

| #   | Repositório                                    | Área no LegisPro                             | Licença observada        | Recomendação                                                                       | Uso proposto                                                                                                                                                      |
| --- | ---------------------------------------------- | -------------------------------------------- | ------------------------ | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 21  | `dip/cmdk` (`cmdk`)                            | Command Palette (Ctrl+K)                     | MIT                      | **APROVADO**                                                                       | Mecânica de lista filtrável/atalho para busca+ações universais. Repo transferido de `pacocoursey/cmdk` — mesmo mantenedor, histórico preservado.                  |
| 22  | `JohannesKlauss/react-hotkeys-hook`            | Atalhos de teclado                           | MIT                      | **APROVADO**                                                                       | `Ctrl+K` global e atalhos futuros — 2,9 KB gzip, zero dependências.                                                                                               |
| 23  | `clauderic/dnd-kit`                            | Kanban (Ações, Agenda/CRM)                   | MIT                      | **JÁ ADOTADO** — nenhuma ação                                                      | Já em produção (`@dnd-kit/core@6.3.1`). Trabalho real é arquitetural: unificar os dois boards e formalizar autorização server-side, não adoção de lib.            |
| 24  | `krisk/Fuse` (`fuse.js`)                       | Refino local de busca/listas pequenas        | **Apache-2.0** (não MIT) | **APROVADO — escopo restrito**                                                     | Nunca mecanismo principal de busca multi-tenant (PostgreSQL é a fonte). Só sobre resultado já carregado no client.                                                |
| 25  | `bvaughn/react-resizable-panels`               | Workspace Cliente/Processo (painel duplo)    | MIT                      | **POC**                                                                            | Layout redimensionável para reduzir troca de contexto. Validar mobile/tablet e teclado no divisor antes de comprometer.                                           |
| 26  | `TanStack/virtual` (`@tanstack/react-virtual`) | Listas grandes (auditoria, timelines)        | MIT                      | **APROVADO**                                                                       | Preferível a `react-window` pela integração nativa com `TanStack Table` (já aprovado, #7). Não virtualizar por padrão — só sob demanda real.                      |
| 27  | `schedule-x/schedule-x`                        | Agenda jurídica (POC, não substitui a atual) | MIT (núcleo)             | **POC** · Premium (resource/gantt/scheduling-assistant/draw) = **REVIEW_REQUIRED** | Recorrência de evento é lacuna real hoje. POC deve usar só os pacotes gratuitos — Resource Scheduler/Gantt não têm equivalente OSS, são comerciais.               |
| 28  | `xyflow/xyflow` (`@xyflow/react`)              | Construtor visual de automações (futuro)     | MIT                      | **POC de adequação da lib** — não implementar a feature                            | "React Flow Pro" é patrocínio/suporte, não feature-gating (núcleo MIT sempre completo). 58,5 KB gzip — exige lazy-load. Motor de automação fica fora do frontend. |

## Ordem prática de adoção

### Grupo A — ganho imediato / baixo risco

1. `file-type`
2. `pino`
3. `otplib` + `node-qrcode`
4. `react-email`
5. `p-queue` + `p-retry`

### Grupo B — features jurídicas de alto valor

1. `tiptap`
2. `pdfkit`
3. `pdf-lib` quando houver edição/manipulação de PDF
4. `docx`
5. `TanStack/query`
6. `TanStack/table` apenas nas telas que justificarem

### Grupo C — integrações comerciais e operacionais

1. `mercadopago/sdk-nodejs`
2. `googleapis/google-api-nodejs-client`
3. `sharp`
4. `pg-boss`

### Grupo D — IA e escala

1. `openai/openai-node`
2. `anthropics/anthropic-sdk-typescript`
3. `open-telemetry/opentelemetry-js` somente quando a complexidade operacional justificar

### Grupo E — produtividade e workspace jurídico (ondas em `docs/legispro/productivity/PRODUCTIVITY_ROADMAP.md`)

1. `cmdk` + `react-hotkeys-hook` (Command Palette — Onda 1)
2. `@dnd-kit/*` — já adotado, só trabalho arquitetural (unificação de Kanban — Onda 2)
3. `fuse.js` — escopo restrito a refino local (Onda 1, dentro da Command Palette)
4. `@tanstack/react-virtual` — só sob demanda real de volume (Onda 2)
5. `react-resizable-panels` — POC do Workspace Cliente/Processo (Onda 2, decisão de seguir para Onda 3)
6. `schedule-x` — POC analítica da Agenda, núcleo gratuito só (Onda 3)
7. `@xyflow/react` — POC de adequação da lib como camada visual, sem motor de automação (Onda 3)

## Decisões explícitas

- **Não substituir RBAC próprio** por CASL/Casbin.
- **Não usar framework multi-tenant que injete `tenantId` cegamente** no Prisma.
- **Não instalar Redis/BullMQ só por antecipação**; `pg-boss` é candidato mais coerente com a stack atual se precisarmos de jobs persistentes antes de existir necessidade real de Redis.
- **Não adotar n8n/Temporal como motor interno principal do produto nesta fase**; automações determinísticas simples devem nascer sobre o `LegalEventBus` e regras do próprio LegisPro.
- **Não usar projeto de assinatura eletrônica open source como substituto automático de provedor juridicamente validado**. A primeira integração deve comparar Clicksign/ZapSign/DocuSign/alternativas sob critérios jurídicos, API, webhook, evidências e LGPD.
- **Não instalar todas as bibliotecas desta shortlist agora.** Esta documentação é um catálogo de decisão para evitar reconstruir componentes maduros quando a feature correspondente entrar no roadmap.

## Critério obrigatório antes de instalar qualquer candidato

Antes de adicionar qualquer dependência ao `package.json`, registrar no PR/commit:

- funcionalidade que ela resolve;
- alternativa de implementação própria considerada;
- licença da versão exata;
- `engines`/runtime exigido;
- manutenção/atividade recente;
- vulnerabilidades conhecidas;
- custo de bundle/runtime/infra;
- impacto multi-tenant/LGPD;
- testes de integração;
- atualização de `THIRD_PARTY_NOTICES.md` quando aplicável.

## Observações da pesquisa de 08/09/2026

- `Tiptap`, `TanStack Query`, `TanStack Table`, SDK Mercado Pago, Google APIs, `sharp`, `otplib`, `pino`, `pg-boss`, React Email, `p-queue`, `p-retry` e OpenTelemetry apresentaram atividade recente e repositórios não arquivados no snapshot consultado.
- `pdf-lib` permanece viável e não arquivado, mas seu último push observado foi em 2024; por isso ele fica como ferramenta especializada de manipulação e não como única base de geração documental.
- `node-qrcode` também é estável, porém com atividade de código menor; seu escopo é pequeno e bem definido.
- O SDK atual da OpenAI exige atenção especial ao runtime Node do LegisPro antes da adoção.

---

**Status:** documentação de shortlist. Nada instalado ou incorporado ao código nesta etapa (itens #1-20, snapshot 08/09/2026, e #21-28, snapshot 09/09/2026 — fase OSS-PROD-01).
