# Módulos por plano (Feature-024)

O painel do Legispro é dividido nos quatro módulos comerciais do catálogo
`erp_juridico` do LeadForge. **Permissão (cargo) e módulo (plano) são
independentes: o usuário precisa dos dois.** O módulo é decidido no servidor;
o menu só reflete a decisão.

| Módulo (`key`) | Recursos de permissão (`RESOURCE_MODULE`)                                                                                                       |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `essencial`    | dashboard, clients, attendances, appointments, agenda, reminders, crm, articles, users, roles, departments, settings, audit, data_import_export |
| `processos`    | processes, actions, deadlines, hearings, agreements, contracts, partners                                                                        |
| `documentos`   | documents                                                                                                                                       |
| `honorarios`   | finance, profitability, marketing                                                                                                               |

Fonte única: `src/lib/modules/catalog.ts`. Um teste garante que todo recurso do
catálogo RBAC pertence a um módulo (recurso novo sem módulo reprova a suíte).

## Como o plano é aplicado

- `Tenant.entitlements` (JSON `{ "modules": ["essencial", ...] }`). `null` =
  escritório sem plano registrado → todos os módulos (compatível com o que já
  existia). JSON malformado falha fechado: só o `essencial`.
- `requireTenantPermission` (`src/lib/tenant/context.ts`) devolve **403** com o
  nome do módulo quando o recurso não está no plano — vale também para o cargo
  legado `ADMIN`.
- O menu (`PanelNav`) esconde os itens dos módulos fora do plano.
- O `essencial` é sempre incluído.

## Ponte LeadForge → Legispro

**LeadForge** (`Back_end/src/lib/saas-legispro-bridge/`): o job
`saas-legispro-sincronizar` (a cada 15 min, `POST /api/cron/saas-legispro-sincronizar`)
percorre as organizações com `erp_juridico`, calcula os módulos que o escritório
**pode operar agora** (`jur.essencial/processos/documentos/financeiro` →
`essencial/processos/documentos/honorarios`; módulo só em leitura/exportação não
é liberado, o Legispro ainda não tem modo somente-leitura) e chama o Legispro.
Inerte sem `LEGISPRO_BRIDGE_URL` e `LEGISPRO_PLATFORM_SECRET`. Falha vira linha na
trilha (`saas.legispro_sync`) e a próxima rodada repete.

**Legispro** (`POST /api/platform/tenants/:slug/provision`, slug = `org-<id>`):
cria o escritório, a unidade, o cargo Administrador e o titular (dono ativo da
organização no LeadForge) com uma senha aleatória que ninguém conhece, e grava os
módulos. O titular define a própria senha pelo botão **"Definir minha senha"**
do e-mail de boas-vindas (link de uso único, 72 h, `/painel/definir-senha#t=…`;
mesma tabela e garantias da recuperação de senha). Idempotente. Segurança: segredo
`LEGISPRO_PLATFORM_SECRET` (tempo constante; sem ele, 503); e-mail do titular que
já existe em outro escritório → 409 sem alterar nada; escritório suspenso não é
reativado; nenhuma senha é enviada, logada ou devolvida. A rota mais simples
`PUT /api/platform/tenants/:slug/entitlements` continua para ajustar só os módulos.

**Teste grátis (Feature-074 da LeadForge), campos opcionais do provision:**

- `trialEndsAt` (ISO ou `null`): fim do teste grátis decidido pela LeadForge.
  O LegisPro grava em `Tenant.trialEndsAt` e mostra ao titular, no painel
  inicial, "Teste grátis até dd/mm/aaaa às hh:mm (horário de Brasília)".
  `null` apaga o aviso (já pagou ou nunca houve teste). Ausente ou inválido não
  muda nada. Envio atrasado (`syncedAt` mais antigo) é ignorado, como o resto.
  É só aviso: o acesso continua decidido por `access`.
- `owner.birthDateKnown` (booleano): a LeadForge conhece a data de nascimento
  do titular. Nunca vem a data. Encerra os lembretes opcionais de data de
  nascimento do titular (Feature-074, etapa 074.5).

**Recuperação de acesso (Feature-026.1):** se o e-mail de boas-vindas falhar
(`ownerEmailSent: false`, registrado na trilha) ou o titular esquecer a senha, ele
usa "Esqueci minha senha" em `/painel/login`: o Legispro envia um código de 6
dígitos por e-mail (vale 15 min, uso único, 5 tentativas) e ele define a nova
senha.

**Lacunas conhecidas:** (1) o cadastro com nome completo, CPF/CNPJ, endereço e
telefone e a validação do e-mail por código na assinatura (Feature-026.2) ainda não
existem; (2) ~~o job roda a cada 15 min~~ — agora, logo após o commit de um pagamento
confirmado (webhook ou conciliação), o LeadForge dispara a sincronização na hora
(`saas-legispro-bridge/after-settlement.ts`, fire-and-forget, nunca lança e não
toca em dinheiro); o job de 15 min continua como rede de segurança.

## Teste manual (local)

Banco de dev: `docker compose -f docker-compose.dev.yml up -d` (porta 5435),
`npx prisma migrate deploy`, seed do admin e `npx next dev -p 3002`. Depois de
`PUT` com `["honorarios"]`, `/api/painel/financeiro` responde 200 e
`/api/painel/processos` responde 403.

## O que precisa para a ligação funcionar

| Onde                 | Variável                   | Valor                                                                                                        |
| -------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------ |
| LeadForge (Back_end) | `LEGISPRO_BRIDGE_URL`      | URL do Legispro, sem barra final (local: `http://localhost:3002`)                                            |
| LeadForge (Back_end) | `LEGISPRO_PLATFORM_SECRET` | segredo longo e aleatório                                                                                    |
| Legispro             | `LEGISPRO_PLATFORM_SECRET` | **o mesmo valor**                                                                                            |
| Legispro             | SMTP (`SMTP_*`)            | para o e-mail de boas-vindas ao titular                                                                      |
| Legispro             | `EMAIL_FROM`               | `no-reply@…` (alias da conta SMTP); o nome padrão é "LegisPro · LeadForge Digital" (`EMAIL_FROM_NAME` troca) |

Sem as duas do LeadForge a ponte fica inerte. O titular recebe o link "Definir
minha senha" por e-mail e pode usar "Esqueci minha senha" se o e-mail falhar ou o
link vencer.
