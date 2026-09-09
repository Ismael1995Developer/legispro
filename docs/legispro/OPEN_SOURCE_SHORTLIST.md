# OPEN SOURCE SHORTLIST — LegisPro

> Fonte de verdade única (CONS-07, consolidação 09/09/2026) — antes uma lista de "20", agora 29 itens numerados (1-29, mais 3 sub-linhas `b` de camada comercial/alternativa: 1b, 26b, 27b — 32 linhas de dados no total) e crescendo; o nome fixo "20" deixou de descrever o conteúdo, daí o rename de `OPEN_SOURCE_SHORTLIST_20.md`. Snapshots: pesquisa original **08/09/2026** (itens #1-20), extensão de produtividade/workspace **09/09/2026** — fase OSS-PROD-01 (itens #21-28), e o dev tool **09/09/2026** — fase OSS-UX-01 (item #29). **Nenhum item desta lista deve ser instalado apenas por estar aprovado**: antes de cada adoção real, confirmar versão exata, `LICENSE` da tag, `engines`, vulnerabilidades, impacto de bundle/runtime e compatibilidade com a versão atual de Node/Next.js — mesmo para um item já `ADOPTED` (a versão pode ter avançado desde a última auditoria).

## Regra de uso

O LegisPro é software proprietário da LeadForge Digital. O uso de bibliotecas open source abaixo é permitido apenas respeitando a licença original de cada projeto e mantendo os avisos obrigatórios em `THIRD_PARTY_NOTICES.md`/`THIRD_PARTY_LICENSES.md` quando aplicável. Não adotar automaticamente projetos GPL-only, AGPL, SSPL, BSL ou source-available com restrições incompatíveis com SaaS fechado. Revalidar a licença no commit/versão efetivamente instalada.

## Legenda

**Status**: `ADOPTED` (código real já escrito/mergeado, com testes) · `APPROVED` (auditado, pronto para adoção quando a fase de implementação vier) · `POC` (vale um protótipo isolado antes de decidir) · `DEFERRED` (adequado, não prioritário agora) · `REVIEW_REQUIRED` (licença/modelo comercial exige decisão humana explícita antes de qualquer adoção) · `REJECTED` (não recomendado).

**Categoria**: `Core` (estrutural, difícil reverter depois de adotado) · `Plan` (feature vendável/diferenciação por plano) · `Add-on` (módulo opcional, isolado) · `Consumption` (suporte interno, sem exposição direta ao usuário) · `Dev Tool` (nunca entra no bundle/runtime).

**Onda**: numeração de `docs/legispro/productivity/LEGISPRO_PRODUCTIVITY_MASTER_PLAN.md` (Onda 0 = fundação já em andamento/OSS Group A; Onda 1-3 = produtividade/workspace). Itens de áreas de produto não cobertas por essa numeração (documentos jurídicos, billing, IA, observabilidade) mostram `—` aqui — seguem sua própria sequência em "Ordem prática de adoção" abaixo, não competem pelo mesmo roadmap.

## Shortlist unificada

| ID  | Biblioteca                                     | Versão candidata                                            | Licença                  | Categoria          | Uso no LegisPro                                         | Status                                                 | Runtime/Dev Tool   | Onda   | Observação                                                                                                                     |
| --- | ---------------------------------------------- | ----------------------------------------------------------- | ------------------------ | ------------------ | ------------------------------------------------------- | ------------------------------------------------------ | ------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------ |
| 1   | `ueberdosis/tiptap` (núcleo)                   | `@tiptap/react@3.31.3` (núcleo)                             | MIT                      | Core               | Editor rich-text de contratos/modelos                   | APPROVED                                               | Runtime            | —      | Pro Extensions/Collaboration/Cloud/Content AI são pagos — ver linha #1b.                                                       |
| 1b  | Tiptap Pro/Collaboration/Cloud/AI              | —                                                           | Comercial                | —                  | Fora do núcleo MIT                                      | REVIEW_REQUIRED                                        | —                  | —      | Confirmado no próprio README do projeto ("Pro Extensions need a valid subscription").                                          |
| 2   | `foliojs/pdfkit`                               | a confirmar na adoção                                       | MIT                      | Core               | Geração de PDF server-side com texto pesquisável        | APPROVED                                               | Runtime            | —      | Candidato principal para geração de documento do zero.                                                                         |
| 3   | `Hopding/pdf-lib`                              | a confirmar na adoção                                       | MIT                      | Add-on             | Preencher/mesclar/manipular PDF existente               | APPROVED com adaptação                                 | Runtime            | —      | Atividade de código menor que PDFKit — só para manipulação, não geração principal.                                             |
| 4   | `dolanmiu/docx`                                | a confirmar na adoção                                       | MIT                      | Core               | Gerar contratos/procurações em Word                     | APPROVED                                               | Runtime            | —      |                                                                                                                                |
| 5   | `sindresorhus/file-type`                       | **`21.3.4`**                                                | MIT                      | Consumption        | Magic bytes reais em uploads                            | **ADOPTED**                                            | Runtime            | Onda 0 | Implementado em `src/lib/uploads/file-type-guard.ts` (OSS Group A), testes passando.                                           |
| 6   | `TanStack/query`                               | `5.102.8`                                                   | MIT                      | Consumption        | Cache/refetch/invalidação de server state               | APPROVED                                               | Runtime            | —      | Introduzir gradualmente por módulo, sem migração big-bang.                                                                     |
| 7   | `TanStack/table`                               | **`8.21.3`** (não `9.x`)                                    | MIT                      | Core               | Tabelas avançadas (clientes/processos/financeiro)       | APPROVED com adaptação                                 | Runtime            | —      | v9 tem <2 meses de vida no momento da reauditoria (OSS-PROD-01) — aguardar maturidade antes de considerar.                     |
| 8   | `mercadopago/sdk-nodejs`                       | a confirmar na adoção                                       | MIT                      | Core               | Billing — assinaturas/pagamentos/webhooks               | APPROVED — obrigatório na fase de billing              | Runtime            | —      |                                                                                                                                |
| 9   | `googleapis/google-api-nodejs-client`          | a confirmar na adoção                                       | Apache-2.0               | Core               | OAuth/Drive/Calendar                                    | APPROVED                                               | Runtime            | —      | Base do `StorageProvider` Google Drive.                                                                                        |
| 10  | `lovell/sharp`                                 | a confirmar na adoção                                       | Apache-2.0               | Consumption        | Otimização de imagem (thumbnails, WebP/AVIF)            | APPROVED                                               | Runtime            | —      |                                                                                                                                |
| 11  | `yeojz/otplib`                                 | **`13.5.0`**                                                | MIT                      | Core               | TOTP/HOTP — fundação de 2FA                             | **ADOPTED (fundação)** — 2FA **não ativado**           | Runtime            | Onda 0 | `src/lib/auth/totp/` — chave de criptografia dedicada (`TOTP_ENCRYPTION_KEY`, corrigido em CONS-02). Sem migration, API ou UI. |
| 12  | `soldair/node-qrcode`                          | **`1.5.4`**                                                 | MIT                      | Consumption        | QR code do pareamento TOTP                              | **ADOPTED (fundação)**                                 | Runtime            | Onda 0 | Mesma fundação de #11 — sem ativação.                                                                                          |
| 13  | `pinojs/pino`                                  | **`10.3.1`**                                                | MIT                      | Consumption        | Logging estruturado + redaction                         | **ADOPTED**                                            | Runtime            | Onda 0 | `src/lib/logging/` — redaction dupla (by-key + `redact.paths` nativo), testado.                                                |
| 14  | `timgit/pg-boss`                               | a confirmar na adoção                                       | MIT                      | Consumption        | Filas/jobs persistentes sobre o PostgreSQL já existente | APPROVED com adaptação                                 | Runtime            | —      | Evita Redis no início.                                                                                                         |
| 15  | `open-telemetry/opentelemetry-js`              | a confirmar na adoção                                       | Apache-2.0               | Consumption        | Traces/metrics distribuídos                             | POC futura                                             | Runtime            | —      | Só quando a complexidade operacional (múltiplos serviços) justificar.                                                          |
| 16  | `resend/react-email`                           | **`@react-email/render@2.1.0`** + `react-email@6.9.5` (dev) | MIT                      | Consumption        | Templates de e-mail transacional                        | **ADOPTED**                                            | Runtime + Dev Tool | Onda 0 | `@react-email/components` descartada (deprecation real + bug de bundle) — templates JSX escritos à mão.                        |
| 17  | `openai/openai-node`                           | a confirmar na adoção                                       | Apache-2.0               | Add-on             | SDK IA — OpenAI                                         | APPROVED com adaptação                                 | Runtime            | —      | Versão pesquisada exige Node `>=22`; CI atual usa Node 20 — alinhar runtime antes de integrar.                                 |
| 18  | `anthropics/anthropic-sdk-typescript`          | a confirmar na adoção                                       | MIT                      | Add-on             | SDK IA — Anthropic                                      | APPROVED                                               | Runtime            | —      | Suporta Node 20 LTS.                                                                                                           |
| 19  | `sindresorhus/p-queue`                         | **`9.3.3`**                                                 | MIT                      | Consumption        | Controle de concorrência (APIs externas)                | **ADOPTED**                                            | Runtime            | Onda 0 | `src/lib/runtime/queue.ts` — fila em memória, documentado que nunca é garantia de entrega.                                     |
| 20  | `sindresorhus/p-retry`                         | **`7.1.1`**                                                 | MIT                      | Consumption        | Retry de operação transitória/idempotente               | **ADOPTED**                                            | Runtime            | Onda 0 | `src/lib/runtime/retry.ts` — só reclassifica erro transitório, nunca 401/403/404/422.                                          |
| 21  | `dip/cmdk` (`cmdk`)                            | `1.1.1`                                                     | MIT                      | Core               | Command Palette (Ctrl+K)                                | APPROVED                                               | Runtime            | Onda 1 | Repo transferido de `pacocoursey/cmdk` — verificado legítimo, não sequestro.                                                   |
| 22  | `JohannesKlauss/react-hotkeys-hook`            | `5.3.3`                                                     | MIT                      | Consumption        | Atalhos de teclado                                      | APPROVED                                               | Runtime            | Onda 1 | 2,9 KB gzip, zero dependências.                                                                                                |
| 23  | `clauderic/dnd-kit`                            | `@dnd-kit/core@6.3.1` (já instalado)                        | MIT                      | Core               | Kanban (Ações, Agenda/CRM)                              | **ADOPTED** (já em produção)                           | Runtime            | Onda 2 | Trabalho real é arquitetural — unificar os 2 boards, formalizar autorização server-side.                                       |
| 24  | `krisk/Fuse` (`fuse.js`)                       | `7.5.0`                                                     | **Apache-2.0** (não MIT) | Add-on             | Refino local de busca/listas pequenas                   | APPROVED — escopo restrito                             | Runtime            | Onda 1 | Nunca mecanismo principal de busca multi-tenant.                                                                               |
| 25  | `bvaughn/react-resizable-panels`               | `4.12.4`                                                    | MIT                      | Core (se aprovado) | Workspace Cliente/Processo (painel duplo)               | POC                                                    | Runtime            | Onda 2 | Validar mobile/tablet e teclado no divisor antes de comprometer.                                                               |
| 26  | `TanStack/virtual` (`@tanstack/react-virtual`) | `3.14.11`                                                   | MIT                      | Core               | Listas grandes (auditoria, timelines)                   | APPROVED                                               | Runtime            | Onda 2 | Preferível a `react-window` pela integração nativa com `TanStack Table` (#7). Não virtualizar por padrão.                      |
| 26b | `bvaughn/react-window`                         | `2.3.1`                                                     | MIT                      | —                  | Alternativa a #26                                       | DEFERRED                                               | Runtime            | —      | Perde para TanStack Virtual pela integração — não descartado, só não priorizado.                                               |
| 27  | `schedule-x/schedule-x` (núcleo)               | `@schedule-x/calendar@4.8.0` + `@schedule-x/react@4.1.0`    | MIT (núcleo)             | Add-on             | Agenda jurídica — POC, não substitui a atual            | POC                                                    | Runtime            | Onda 3 | Recorrência de evento é lacuna real hoje.                                                                                      |
| 27b | Schedule-X Premium                             | —                                                           | Comercial                | —                  | Resource Scheduler/Gantt/Scheduling Assistant/Draw      | REVIEW_REQUIRED                                        | —                  | —      | Confirmado em `schedule-x.dev/premium` — sem equivalente no núcleo gratuito.                                                   |
| 28  | `xyflow/xyflow` (`@xyflow/react`)              | `12.11.6`                                                   | MIT                      | Plan               | Construtor visual de automações (futuro)                | POC de adequação da lib — feature **não** implementada | Runtime            | Onda 3 | "React Flow Pro" é patrocínio/suporte, núcleo sempre 100% MIT. 58,5 KB gzip — exige lazy-load.                                 |
| 29  | `nextlevelbuilder/ui-ux-pro-max-skill`         | `ui-ux-pro-max-cli@2.15.0`                                  | MIT                      | Dev Tool           | Design intelligence para o Claude Code                  | **ADOPTED**                                            | Dev Tool           | Onda 0 | Instalação reproduzível (não vendorizada, CONS-03) — `npx -y ui-ux-pro-max-cli@2.15.0 init --ai claude`.                       |

## Ordem prática de adoção

Sequência por área de produto — só se aplica onde não há Onda (produtividade/workspace tem sua própria sequência em `docs/legispro/productivity/LEGISPRO_PRODUCTIVITY_MASTER_PLAN.md`):

### Grupo A — ganho imediato / baixo risco (Onda 0 — já implementado nesta consolidação)

1. `file-type` · 2. `pino` · 3. `otplib` + `node-qrcode` (fundação, sem ativação) · 4. `react-email` · 5. `p-queue` + `p-retry`

### Grupo B — features jurídicas de alto valor

1. `tiptap` (núcleo) · 2. `pdfkit` · 3. `pdf-lib` quando houver edição/manipulação de PDF · 4. `docx` · 5. `TanStack/query` · 6. `TanStack/table@8.21.3` apenas nas telas que justificarem

### Grupo C — integrações comerciais e operacionais

1. `mercadopago/sdk-nodejs` · 2. `googleapis/google-api-nodejs-client` · 3. `sharp` · 4. `pg-boss`

### Grupo D — IA e escala

1. `openai/openai-node` · 2. `anthropics/anthropic-sdk-typescript` · 3. `open-telemetry/opentelemetry-js` só quando a complexidade operacional justificar

### Grupo E — produtividade e workspace jurídico

Ver ondas completas em `docs/legispro/productivity/LEGISPRO_PRODUCTIVITY_MASTER_PLAN.md`. Resumo: `cmdk`+`react-hotkeys-hook`+`fuse.js` (Onda 1) → unificação de Kanban (dnd-kit já adotado) + `@tanstack/react-virtual` sob demanda + POC `react-resizable-panels` (Onda 2) → Workspace definitivo + POC `schedule-x` + POC `@xyflow/react` (Onda 3).

## Decisões explícitas

- **Não substituir RBAC próprio** por CASL/Casbin.
- **Não usar framework multi-tenant que injete `tenantId` cegamente** no Prisma.
- **Não instalar Redis/BullMQ só por antecipação**; `pg-boss` é candidato mais coerente com a stack atual se precisarmos de jobs persistentes antes de existir necessidade real de Redis.
- **Não adotar n8n/Temporal como motor interno principal do produto nesta fase**; automações determinísticas simples devem nascer sobre o `LegalEventBus` e regras do próprio LegisPro. Mesmo raciocínio se aplica ao construtor visual de automação (`@xyflow/react`, #28) — camada visual, nunca o motor.
- **Não usar projeto de assinatura eletrônica open source como substituto automático de provedor juridicamente validado**. A primeira integração deve comparar Clicksign/ZapSign/DocuSign/alternativas sob critérios jurídicos, API, webhook, evidências e LGPD.
- **Não instalar todas as bibliotecas desta shortlist agora.** Esta documentação é um catálogo de decisão para evitar reconstruir componentes maduros quando a feature correspondente entrar no roadmap.
- **Nenhum recurso comercial (Tiptap Pro/Collaboration/Cloud/Content AI, Schedule-X Premium) entra na arquitetura como se fosse OSS** — sempre `REVIEW_REQUIRED`, decisão comercial explícita antes de qualquer linha de código.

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
- atualização de `THIRD_PARTY_LICENSES.md` quando aplicável.

## Observações das pesquisas

- **08/09/2026** (itens #1-20): `Tiptap`, `TanStack Query`, `TanStack Table`, SDK Mercado Pago, Google APIs, `sharp`, `otplib`, `pino`, `pg-boss`, React Email, `p-queue`, `p-retry` e OpenTelemetry apresentaram atividade recente e repositórios não arquivados. `pdf-lib` permanece viável mas com último push observado em 2024 — ferramenta especializada, não base principal. `node-qrcode` estável, escopo pequeno. SDK OpenAI exige atenção ao runtime Node.
- **09/09/2026, OSS-A (itens #5, #11-13, #16, #19-20, #29)**: implementação real, versões exatas pinadas, testes passando — detalhe completo em `docs/legispro/oss/OSS_GROUP_A_ADOPTION.md` e `docs/legispro/oss/UI_UX_PRO_MAX_ADOPTION.md`.
- **09/09/2026, OSS-PROD-01 (itens #21-28)**: nenhum instalado — auditoria completa em `docs/legispro/productivity/OSS_PRODUCTIVITY_AUDIT.md`, incluindo verificação direta de 3 riscos de camada comercial na fonte (não assumidos do README).
- **09/09/2026, CONS-02/03 (consolidação)**: reauditados `tiptap`/`TanStack Query`/`TanStack Table` (versão a adotar corrigida para `8.21.3`, não `9.x`) e revisada criticamente a arquitetura de chave do TOTP (`TOTP_ENCRYPTION_KEY` dedicado, não mais derivado de `JWT_SECRET`).

---

**Status:** documentação de shortlist. Itens marcados `ADOPTED` têm código real mergeado nesta branch de consolidação (não em produção — ver `docs/legispro/adr/` e o relatório final da fase). Os demais permanecem só como decisão de catálogo, nada instalado além do já indicado.
