# Contrato LegisPro ↔ LeadForge: monitoramento SIJ (v1)

**Estado (30/11/2026):** os dois lados estão mesclados na `main` e **não publicados**. LegisPro: Bloco A, PR #67 (30/11/2026). LeadForge: Feature-063 (repositório `leadforge_digital`), PR #632 (28/11/2026). A publicação segue a ordem do fim deste documento e fica com a FORGE.

**Versão:** vai no caminho (`/v1/`) e no corpo e nas respostas (`"version": 1`).

## Autenticação

- **As duas direções:** cabeçalho `x-platform-secret` (`LEGISPRO_PLATFORM_SECRET`), o mesmo das rotas `/api/platform/*` que já existem.
  - Sem o segredo configurado: `503`.
  - Segredo errado: `401`.
- **Comandos LeadForge → LegisPro:** `Idempotency-Key` obrigatório (8 a 120 caracteres `[A-Za-z0-9:_.-]`).
  - Mesma chave: mesma resposta, com o cabeçalho `idempotent-replay: true`.
  - Mesma chave em outra ação ou outro pedido: `409 IDEMPOTENCY_KEY_REUSED`.
  - Sugestão da Feature-063: `lf063:<pedido>:<ação>`.

## LegisPro → LeadForge: pedido estruturado

`POST /api/platform/legispro/sij/v1/ativacoes?tenantSlug=<slug>`

```json
{
  "version": 1,
  "requestId": 42,
  "idempotencyKey": "sij-activation:<uuid>",
  "operation": "ACTIVATE",
  "reason": null,
  "oab": { "uf": "RS", "number": "123456", "sijStatus": "REQUESTED" },
  "professionalName": "Nome profissional",
  "retro": { "kind": "FREE", "months": 3, "status": "WAITING_ACTIVATION" },
  "slaDueAt": "2026-11-28T15:00:00.000Z",
  "requester": { "name": "...", "email": "..." }
}
```

- **`operation`:**
  - `ACTIVATE`: ativar no fornecedor;
  - `DEACTIVATE`: remover do fornecedor. Vai com `reason` (`SUBSCRIPTION_CANCELED`, `REFUND` ou `SIJ_REMOVED`) e é gerado pelo LegisPro para evitar custo recorrente.
- **`requester`:** só existe quando o pedido veio de um usuário autenticado, ativo e com e-mail válido (lido do banco). Pedido do sistema (desativação) não tem solicitante. **Nunca vai vazio nem inventado.** A LeadForge abre o chamado em nome do titular da organização, como na Feature-044.
- **Plano e situação do pagamento:** a LeadForge resolve pelos próprios direitos da organização. O LegisPro não os envia.
- **Resposta esperada:** `200 { created: boolean, ticketId?: string }`. A LeadForge deduplica por `idempotencyKey`.
- **Nenhum conteúdo jurídico.** Só escritório, OAB, nome profissional, operação, prazo e retroativo.

**Entrega, novas tentativas e reserva:**

| Situação                                                             | O LegisPro faz                                                                                                                                                                                                   |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `2xx`                                                                | Chamado aberto. Grava `ticketChannel = STRUCTURED` e `ticketId`                                                                                                                                                  |
| Rede, `5xx`, `429` ou outro erro                                     | Pendente, com backoff de 1, 5, 30, 120 e 360 min, **pelo mesmo canal e com a mesma chave** (a LeadForge pode ter gravado)                                                                                        |
| `404` ou `501` (rota ainda não publicada) e canal ainda não definido | **Reserva:** `POST /api/platform/legispro/suporte` (`category: "PLAN"`, mesma `idempotencyKey`). Só com solicitante autenticado; sem ele fica pendente com `NO_REQUESTER_EMAIL`. Grava `ticketChannel = SUPPORT` |
| Canal já definido                                                    | Nunca troca. Um pedido gera um chamado                                                                                                                                                                           |
| `LEADFORGE_SIJ_SUPPORT_FALLBACK=0`                                   | Reserva desligada                                                                                                                                                                                                |

Os reenvios acontecem pelo cron `POST /api/cron/sij-activation` (a cada 30 min no `legispro_cron`) e quando o painel de OABs do escritório abre.

## LeadForge → LegisPro (v1)

Base: `/api/platform/sij/v1/activation-requests`.

| Método e caminho                              | Corpo                                                             | Efeito                                                                                                                                                                                                                                                                                                                       |
| --------------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /?status=&operation=&updatedSince=<ISO>` | —                                                                 | Lista para a fila e a **reconciliação** (`updatedSince` traz só o que mudou). Campos: `id`, `operation`, `reason`, `tenantSlug`, `oab {uf, number, sijStatus}`, `status`, `ticketStatus`, `ticketChannel`, `ticketId`, `ticketError`, `slaDueAt`, `overdue`, `createdAt`, `updatedAt`, `activatedAt`, `failureCode`, `retro` |
| `GET /:id`                                    | —                                                                 | Um pedido, com os mesmos campos                                                                                                                                                                                                                                                                                              |
| `POST /:id/register`                          | `{ actor, accountKey? }`                                          | "Cadastro realizado no SIJ": OAB → REGISTERED. O cliente vê "cadastrada no fornecedor: ativação em andamento". **Não ativa**                                                                                                                                                                                                 |
| `POST /:id/confirm`                           | `{ actor, confirmVendorActive: true, accountKey?, allowShared? }` | **ACTIVATE:** OAB → ACTIVE (única forma); pedido → ACTIVATED; retroativo gratuito → QUEUED; entrega o que já chegou, sem chamar o SIJ. **DEACTIVATE:** a equipe confirmou a remoção; OAB → SUSPENDED (ou NONE, se só pedida); pedido → DONE; ativação aberta da OAB e retroativo pendente → CANCELLED                        |
| `POST /:id/retro`                             | `{ actor, paymentConfirmed: true, paymentRef?, months? }`         | Retroativo adicional pago: cria ou libera o uso. Repetir não cria outro                                                                                                                                                                                                                                                      |
| `POST /:id/suspend`                           | `{ actor, reason? }`                                              | OAB → SUSPENDED                                                                                                                                                                                                                                                                                                              |
| `POST /:id/cancel`                            | `{ actor, reason? }`                                              | ACTIVATE: pedido → CANCELLED; OAB ativa → SUSPENDED, pedida → NONE. DEACTIVATE: só encerra o pedido                                                                                                                                                                                                                          |
| `POST /:id/failure`                           | `{ actor, code }` (`[A-Z0-9_]`)                                   | ACTIVATE: pedido → FAILED; OAB → NONE (pode pedir de novo). DEACTIVATE: só registra a falha                                                                                                                                                                                                                                  |

"Solicitar informações adicionais" e "iniciar atendimento" ficam só no chamado da LeadForge e não mudam o estado no LegisPro.

**Erros:** `{ ok: false, error, message }`, com status HTTP do domínio. Os códigos:

- `400 INVALID_BODY`, `400 IDEMPOTENCY_KEY_REQUIRED` e `400 INVALID_FILTER`;
- `404 NOT_FOUND`;
- `409 INVALID_TRANSITION`, `409 OAB_SHARED_REQUIRES_APPROVAL` e `409 TENANT_NOT_ENTITLED`.

## Desativação por cancelamento (sem custo indevido)

O cron do LegisPro reconcilia as OABs pedidas, cadastradas ou ativas. Quando o escritório perdeu o direito, gera **um** pedido `DEACTIVATE` por OAB (índice parcial), que vira chamado pela mesma via.

- **Gera pedido:** `CANCELED` (assinatura), `accessBlock = refund`, ou SIJ fora do plano (`entitlements` sem `sij`).
- **Não gera:** pendência de pagamento (`awaiting_payment`) nem suspensão temporária.
- **A OAB só muda com a confirmação da equipe** (`confirm` do pedido DEACTIVATE). A distribuição de publicações já para antes disso, porque o escritório deixa de ser elegível.

## Fatos para a Gestão SaaS

`GET /api/platform/tenants/:slug/facts` ganhou:

- `sijOabsActive`: OABs com SIJ ativo (base do custo de R$ 29,90 por OAB, configurado na LeadForge);
- `sijOabsPending`: OABs pedidas ou cadastradas, aguardando ativação.

O parser da LeadForge (`parseLegisproFacts`) ignora chaves extras, então é compatível com a versão atual.

## Consumo dos provedores (A6.1, Feature-068)

`GET /api/platform/providers/v1/usage?from=AAAA-MM-DD&to=AAAA-MM-DD[&tenantSlug=<slug>]`

Só leitura do banco do LegisPro: nunca chama um provedor. Responde só números, datas e códigos. Não sai nome, OAB, CNJ, conteúdo, mensagem de erro, conta do fornecedor nem preço. O exemplo completo é [`usage-v1.example.json`](../../src/lib/providers/__fixtures__/usage-v1.example.json), o mesmo arquivo nos dois repositórios, conferido por teste em cada lado.

- **Período:** inclusivo, no fuso de São Paulo, até 92 dias e sem data futura. O dia é o do início da execução. O dia de hoje ainda pode crescer.
- **Erros:** `400 INVALID_PERIOD`, `400 INVALID_SLUG`, `401 UNAUTHORIZED`, `404 NOT_FOUND`, `500 INTERNAL` e `503 PLATFORM_BRIDGE_DISABLED`.

**Sem `tenantSlug` (`scope: "PLATFORM"`):** o total da conta, por provedor e por dia.

| `measurement` | Significado                                            | `calls`            |
| ------------- | ------------------------------------------------------ | ------------------ |
| `MEASURED`    | Todas as chamadas foram contadas. Dia sem execução = 0 | Número exato       |
| `PARTIAL`     | Há execução sem contagem                               | O mínimo conhecido |
| `UNAVAILABLE` | Nada foi contado                                       | `null`, nunca zero |

| `reasons`                 | Quando                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------ |
| `LEGACY_SYNC_NOT_METERED` | Sincronização antiga, por escritório (`SIJ_CENTRAL_SYNC` desligada): não conta as chamadas |
| `RUN_ABANDONED`           | O processo parou no meio e não gravou as chamadas feitas                                   |
| `RUN_IN_PROGRESS`         | Execução ainda aberta                                                                      |
| `NOT_METERED`             | Provedor sem medição (DJEN: gratuito e com cache)                                          |
| `SHARED_CALLS`            | Chamada da conta da plataforma, que não pertence a um escritório                           |

**Com `tenantSlug` (`scope: "TENANT"`):** OABs ativas, entregas por dia e chamadas do retroativo daquele escritório. `calls` é sempre `null` (`SHARED_CALLS`).

**Para não contar em dobro:**

- O total de chamadas é só o de `scope: "PLATFORM"`. Ele já inclui o retroativo (`callsByTrigger.retro`). O `retro.callsAllTime` do escritório é acumulado, não é do período, e vem com `includedInPlatformTotal: true`: não some.
- Custo por OAB usa `oabs.activeDistinct`. A mesma inscrição ativa em dois escritórios conta 2 em `activeLinks` e 1 em `activeDistinct`. Somar `sijOabsActive` dos fatos, escritório a escritório, conta a compartilhada duas vezes.
- `oabs` é a foto do instante `generatedAt`, não do período.

**Evolução:** a LeadForge recusa o pacote inteiro se houver campo desconhecido. Campo novo exige publicar a LeadForge antes, ou um `/v2/`.

## Estados

| Entidade                 | Estados                                                                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `MonitoredOab.sijStatus` | NONE → REQUESTED → REGISTERED → ACTIVE → SUSPENDED                                                                                    |
| Pedido `ACTIVATE`        | OPEN → ACTIVATED \| CANCELLED \| FAILED (um OPEN por OAB)                                                                             |
| Pedido `DEACTIVATE`      | OPEN → DONE \| CANCELLED \| FAILED (um OPEN por OAB)                                                                                  |
| Chamado                  | PENDING → OPEN (canal STRUCTURED ou SUPPORT, fixo)                                                                                    |
| Retroativo               | FREE: WAITING_ACTIVATION → QUEUED → RUNNING → DONE \| FAILED. PAID: AWAITING_PAYMENT → (pagamento) → WAITING_ACTIVATION \| QUEUED → … |

## Configuração comercial (sempre da LeadForge)

| Campo                                  | Uso                                         | Sem valor     |
| -------------------------------------- | ------------------------------------------- | ------------- |
| `modules` contém `sij` (e `processos`) | SIJ incluso (Plus/Premium) ou extra (Basic) | Basic sem SIJ |
| `limits.sijOabs` (0–50)                | OABs com SIJ pedido, cadastrado ou ativo    | 1             |
| `limits.sijRetroMonths` (1–12)         | Período do retroativo                       | 3             |
| `limits.djenOabs` (1–5)                | OABs no DJEN                                | 1             |

O primeiro retroativo de cada escritório é gratuito; os seguintes aguardam o `retro`. Preço e custo ficam no catálogo e no perfil de provedor da LeadForge. **O LegisPro não fixa nem exibe preço.**

## Lado LeadForge (Feature-063)

| Item                 | Como fica                                                                                                                                                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entrada              | `POST /api/platform/legispro/sij/v1/ativacoes` (rota de máquina da ponte). Resposta `{ created, requestId, ticketId }`; `ticketId` é o protocolo do chamado, nulo até o agendador criá-lo                                                                                 |
| Chamado              | Categoria "LegisPro — Monitoramento Jurídico" (`LEGAL_MONITORING`), aberta só pelo sistema. Usa a mesma `idempotencyKey`: se a reserva pelo suporte chegou antes, o chamado é reaproveitado                                                                               |
| Ações da equipe      | Gestão SaaS → Monitoramento LegisPro: iniciar, pedir informações, cadastro realizado no SIJ (`register`), confirmar ativação (`confirm`, só depois do cadastro e com confirmação explícita), confirmar remoção, falha, liberar retroativo (`retro`), suspender e cancelar |
| Envio ao LegisPro    | Fila com `Idempotency-Key` `lf063:<pedido>:<ação>:<seq>`, igual em toda tentativa. Rede, 5xx e 429 repetem com backoff; outro 4xx encerra e avisa a equipe                                                                                                                |
| Alertas              | Sino dos Masters, um por evento: nova solicitação, desativação pendente, retroativo aguardando pagamento, 4 h para vencer, prazo ultrapassado e falha de comunicação                                                                                                      |
| Custo do fornecedor  | Recurso externo `legispro.sij_oab`: **R$ 29,90 mensal por OAB ativa** (confirmado em 28/11/2026), `costBillingMode = PER_UNIT_MONTHLY`                                                                                                                                    |
| Retroativo adicional | Serviço de cobrança única `sij_retroativo` no catálogo. Um pagamento libera um retroativo só                                                                                                                                                                              |
| Limites              | `sijOabs` e `sijRetroMonths` saem só com `LEGISPRO_SEND_SIJ_LIMITS=1`, limitados a 0–50 e 1–12. O LegisPro sem o Bloco A recusaria a chave desconhecida                                                                                                                   |
| Onboarding           | Fato `lp.sij` (OAB ativa no SIJ, pelos fatos `sijOabsActive`) para passo configurado                                                                                                                                                                                      |

**Ordem de publicação:**

1. LegisPro com o Bloco A;
2. LeadForge com a Feature-063;
3. `LEGISPRO_SEND_SIJ_LIMITS=1`;
4. custo e preços cadastrados no catálogo pela equipe.
