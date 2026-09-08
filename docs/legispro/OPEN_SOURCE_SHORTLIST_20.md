# OPEN SOURCE — SHORTLIST DE 20 REPOSITÓRIOS PARA O LEGISPRO

> Snapshot de pesquisa: **08/09/2026**. Esta lista prioriza bibliotecas/repositórios que podem acelerar o LegisPro sem substituir a arquitetura própria do produto. **Nenhum item desta lista deve ser instalado apenas por estar aprovado**: antes de cada adoção, confirmar versão, `LICENSE`, `engines`, vulnerabilidades, impacto de bundle/runtime e compatibilidade com a versão atual de Node/Next.js.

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

**Status:** documentação de shortlist. Nada instalado ou incorporado ao código nesta etapa.
