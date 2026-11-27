# Relatório de auditoria

## Auditoria inicial (Fase 1), 26/11/2026

- **Tipo:** não destrutiva, só leitura de código, configuração e documentação. Não houve execução contra banco, rede externa ou produção.
- **Linha de base:** `a16a37f` (`feat/capacidade-painel`) mais o working tree.
- **Ferramentas:** `rg`/`grep`, `git diff`, leitura dirigida. O índice semântico local (`local_search`, ver `CLAUDE.md`) não estava disponível nesta sessão.
- **Método:**
  - Três frentes paralelas: infra/cache/jobs, segurança e banco/módulos.
  - Os achados graves (SEC-001, SEC-002, SEC-003, SEC-004, BUG-001, BUG-005, BUG-007, BUG-012) foram **verificados uma segunda vez por leitura direta** antes de entrar no backlog.
  - Itens que dependem de dado de produção, configuração externa ou carga ficaram como **Hipótese**.

## Stack e infraestrutura

| Camada      | Tecnologia                                                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------------------------- |
| App         | Next.js 15.5 (App Router, `output: standalone`), React 19.1, TypeScript 5.9, Node 22 (imagem)                       |
| Dados       | PostgreSQL 16 + Prisma 6.16; 75 models, 67 migrations                                                               |
| Auth        | JWT (jsonwebtoken 9) em cookie httpOnly; bcrypt; TOTP implementado mas desligado                                    |
| Logs        | pino 10 com redação (pouco adotado) e `console.*`                                                                   |
| Fila/retry  | `p-queue`/`p-retry` (em memória, só nos testes)                                                                     |
| Jobs        | Container `legispro_cron` chamando `/api/cron/*` por HTTP a cada 15 min                                             |
| Deploy      | GitHub Actions publica a imagem no Docker Hub privado; Watchtower na VPS puxa `:latest`                             |
| Proxy       | Nginx Proxy Manager (rede `legispro_proxy`)                                                                         |
| Integrações | Google Agenda/Drive (OAuth), SIJ (publicações), DJEN, Meta Ads, LeadForge (ponte de plano/capacidade/suporte), SMTP |
| Billing     | Mercado Pago **na LeadForge**; o LegisPro só recebe entitlements                                                    |
| CI          | `prisma validate`, typecheck, ESLint, Prettier, vitest e build. Sem varredura de segurança                          |

## Mapa de módulos

LOC são de `.ts` fora de teste em `src/lib/<dir>`. "Testes" é a quantidade de `*.test.ts`.

| Grupo                                | Principais arquivos                                                                                                       | LOC aprox. | Testes                       | Risco inicial                          |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | ---------- | ---------------------------- | -------------------------------------- |
| Auth / usuários / permissões         | `lib/auth.ts`, `lib/auth/*`, `lib/users/repository.ts`, `lib/permissions`, `lib/roles`, `lib/departments`, `lib/security` | 4,6 mil    | 18                           | **Alto** (SEC-002, 005, 007, BUG-012)  |
| Multi-tenancy                        | `lib/tenant/context.ts`, `assert-in-tenant.ts`, `public-resolution.ts`                                                    | 0,4 mil    | 12 (integração cross-tenant) | Médio (SEC-012, DB-003)                |
| Clientes / partes                    | `lib/clientes`, `lib/partes`                                                                                              | 1,1 mil    | 6                            | Médio (BUG-007, 009)                   |
| Processos / ações / casos / workflow | `lib/processos`, `lib/acoes`, `lib/casos`, `lib/workflow`, `lib/contracts`, `lib/atendimentos`                            | 18 mil     | 39                           | **Alto** (BUG-001, 003, 006)           |
| Monitoramento                        | `lib/publicacoes`, `lib/sij`, `lib/djen`; cron `sij-publications`                                                         | 2,9 mil    | 11                           | Médio (BUG-005, 010)                   |
| Prazos                               | dentro de `processos`, `agenda` e `dashboard`                                                                             | —          | 9                            | Médio (BUG-013)                        |
| Agenda / tarefas / kanban            | `lib/agenda` (inclui `action-sync`, `google-*`), `lib/tags`                                                               | 3,7 mil    | 11                           | **Alto** (SEC-003, BUG-003, 004, 008)  |
| Notificações / e-mail                | `lib/agenda/reminder-repository.ts`, `lib/reminders`, `lib/email`                                                         | 0,9 mil    | 5                            | Médio (BUG-011, OPS-001)               |
| Documentos / uploads                 | `lib/documentos`, `lib/uploads`, `api/painel/upload`                                                                      | 1,4 mil    | 6                            | Baixo (SEC-016)                        |
| Integrações                          | `lib/integracoes` (Google, Meta), `lib/marketing`, `lib/comunicacao`                                                      | 3 mil      | 9                            | Médio (SEC-001, 011)                   |
| Marketplace / módulos / cotas        | `lib/modules`, `lib/marketplace`                                                                                          | 0,6 mil    | 3                            | **Alto** (BUG-002)                     |
| Plataforma / Gestão SaaS / LeadForge | `lib/platform`, `lib/runtime`, `lib/web-vitals`, `lib/observability`; `api/platform/*`                                    | 2,4 mil    | 19                           | **Alto** (SEC-006)                     |
| Financeiro                           | `lib/financeiro`, `lib/rentabilidade`, `lib/acordos`, `lib/parceiros`                                                     | 13,8 mil   | 57                           | Médio (PERF-002); não auditado a fundo |
| CRM                                  | `lib/crm`, `lib/behavior-tracker`, `lib/booking`                                                                          | 2,8 mil    | 4                            | Baixo                                  |
| Importação / exportação              | `lib/dados`                                                                                                               | 4,9 mil    | 6                            | Médio (PERF-004, DB-002)               |
| Frontend                             | `src/app/painel/**`, `src/components/**`                                                                                  | —          | poucos                       | Não auditado                           |

## Cobertura desta rodada

| Tema pedido                                    | Cobertura                                                        | Onde estão os achados                     |
| ---------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------- |
| Cadastro e autenticação                        | Lida (login, reset, logout, sessão, troca de senha, OAuth state) | SEC-002, 005, 007, 010, 011, 015; BUG-012 |
| Usuários e permissões                          | Parcial (guards de rota, escalonamento, cotas de assento)        | BUG-002; SEC-013, 019                     |
| Multi-tenancy                                  | Amostra de ~15 rotas `[id]` e padrão de repositórios             | SEC-003, 012; DB-003, 005                 |
| Clientes                                       | Lida (criação, exclusão, conversão de lead)                      | BUG-006, 007, 009                         |
| Processos e movimentações                      | Parcial (exclusão, cota, contrato)                               | BUG-001, 002, 006                         |
| Monitoramento                                  | Lida (sync SIJ)                                                  | BUG-005, 010                              |
| Prazos / agenda                                | Lida (espelho ação→agenda em WIP, eventos, lembretes)            | SEC-003; BUG-003, 004, 008, 013           |
| Notificações                                   | Lida (lembretes, e-mail)                                         | BUG-011; OPS-001                          |
| Documentos e uploads                           | Lida (upload, importação)                                        | SEC-016; PERF-004                         |
| Integrações externas                           | Parcial (Google, SIJ, ponte)                                     | SEC-001, 006, 011                         |
| Marketplace / planos / licenças                | Parcial (cotas, bloqueio de acesso)                              | BUG-002; OPS-005                          |
| Gestão SaaS / LeadForge                        | Lida (ponte, capacidade)                                         | SEC-006; OPS-007                          |
| Frontend / responsividade                      | **Não auditado**                                                 | —                                         |
| Financeiro (regras de negócio)                 | **Não auditado** além do dashboard                               | —                                         |
| Dependências / imagem / segredos (ferramentas) | **Não executado** (Fases 4 e 5)                                  | SEC-021                                   |

## Próximas rodadas sugeridas (uma por vez)

1. Financeiro (13,8 mil LOC): cálculos, arredondamento Decimal, recorrência e concorrência de baixa de pagamento.
2. Frontend do painel: estados de erro, duplo envio de formulário (relaciona com BUG-001 e BUG-007) e responsividade.
3. Usuários e permissões: confirmar SEC-013 e SEC-019.
4. Ferramentas automatizadas (Fases 4 e 5): gitleaks, semgrep, trivy e npm audit, rodando localmente.

## Rodada 2 — Fase 2 (26/11/2026)

Escopo: os dois mecanismos dos P0 e todos os seus equivalentes no código.

**1. Tokens assinados com `JWT_SECRET`.** Foram lidos todos os usos de `jsonwebtoken` e `getJwtSecret`:

| Uso                                   | Antes                                  | Depois                             |
| ------------------------------------- | -------------------------------------- | ---------------------------------- |
| Sessão (login, troca de senha, owner) | `jwt.verify` aceitava qualquer payload | `typ`, HS256, `exp`, sem `purpose` |
| Sessão de suporte/demo                | Idem                                   | Idem                               |
| `readSupportClaim`                    | Verificação própria, aberta            | Mesma verificação da sessão        |
| State do OAuth Google                 | Mesmo segredo da sessão                | Chave derivada, `typ`, `aud`       |
| `authenticateRequest` (Bearer)        | Sem chamador                           | Passa pela verificação nova        |
| Reset de senha (HMAC do código)       | Não é JWT                              | Sem mudança (SEC-011)              |
| Cifra dos tokens Google               | Derivação scrypt                       | Sem mudança (SEC-011)              |

**2. Gravação de ID de usuário vindo da requisição.** Foram cruzados os 83 arquivos que gravam campos de usuário com os que chamam a validação de vínculo. Revisão manual dos repositórios que gravam:

| Repositório                                | Valida vínculo?               |
| ------------------------------------------ | ----------------------------- |
| `processos` (advogado, prazos, audiências) | Sim                           |
| `contracts`                                | Sim                           |
| `reminders` (entidade)                     | Sim                           |
| `acoes`                                    | Sim                           |
| `casos`                                    | Sim                           |
| `parceiros`                                | Sim (pelo tenant do parceiro) |
| `departments`                              | Sim                           |
| Importação (`dados/adapters`)              | Sim (resolve por membership)  |
| `agenda` (eventos)                         | **Não**, corrigido (SEC-003)  |
| `acordos`                                  | **Não**, corrigido (SEC-022)  |
| `users` (gestor/departamentos)             | **Não**, corrigido (SEC-013)  |

**3. Destinatários de e-mail ligados à agenda.** Lembretes, aviso de criação e convite do Google para audiência: cobertos pela validação na escrita, com filtro extra no envio dos lembretes.

**Achado lateral:** SEC-023, o dev escuta em todas as interfaces.

## Rodada 3 — Fases 2.1 e 3 (26/11/2026)

Escopo: só o delta. Nenhuma auditoria anterior foi repetida.

| Verificação                                            | Método                                                                          | Resultado                                                                                                                                                        |
| ------------------------------------------------------ | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formatos de JWT já emitidos com o segredo de sessão    | `git log --all -S "jwt.sign("` (4 commits) e `git show` do state em cada versão | 3 tipos; state sempre com `purpose`, nunca com `email` → ramo legado seguro                                                                                      |
| Exposição de usuário de outro escritório nas listagens | Leitura de `agenda/repository.ts` e `kanban-repository.ts`                      | Nome vinha de 3 includes; corrigido na saída                                                                                                                     |
| Reset, convite, desbloqueio e cifra do Google          | Leitura de `password-reset.ts` e `integracoes/crypto.ts`                        | Construção sólida; acoplamento e rotação da chave do Google = P2 (plano em SECURITY.md)                                                                          |
| Ordem das migrations                                   | Simulação do estado de produção num banco descartável + `migrate diff`          | Deploy fora de ordem aplica e fica sem drift                                                                                                                     |
| Isolamento real dos testes                             | Trava nova + suíte completa num banco `_test` limpo                             | Achou dependências escondidas: id fixo 1 (`mt3`), limpeza incompleta (`demo-entry`), seed obrigatório (`mt1`, `tenant-isolation`, `tenant-admin-real`) → OPS-010 |
| Bugs P1 confirmados                                    | Teste que falha antes da correção                                               | Os 7 reproduzidos (concorrência real em 4) e corrigidos                                                                                                          |
