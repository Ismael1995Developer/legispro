# Billing Architecture — proposta (LEGISPRO-BILLING-01, ainda não implementada)

> **Este documento é arquitetura/proposta, não implementação.** Nenhum código, migração ou dependência de billing foi criada nesta fase. Objetivo: registrar o desenho antes que a fase de implementação comece, para que ela não precise redescobrir as decisões abaixo. Ver `docs/legispro/billing/MERCADOPAGO_LEADFORGE_AUDIT.md` para o que foi auditado em `leadforge_digital` e o que disso é reaproveitável.

## Princípio central

**Pagamento aprovado ≠ permissão concedida.** O webhook do Mercado Pago nunca escreve diretamente em nada que o RBAC ou o resto do produto leia para decidir "o que este tenant pode fazer agora". Ele só confirma que um `Payment` foi pago. Tudo o que acontece depois disso — ativar um plano, liberar um add-on, elevar um limite — passa por um serviço de domínio próprio do LegisPro, nunca por lógica solta dentro da rota de webhook.

```
Mercado Pago
    ↓
Webhook validado (assinatura x-signature + reconsulta autenticada — nunca confia no corpo)
    ↓
Billing Service do LegisPro
    ↓
Subscription / Invoice / Payment  (fatos financeiros — o que foi cobrado, pago, quando)
    ↓
Entitlement  (o que esse pagamento HABILITA — separado do fato financeiro)
    ↓
Tenant Plan / Add-ons / Limits  (o que o resto do produto de fato lê para decidir acesso)
```

Cada seta é uma fronteira de responsabilidade, não uma chamada direta. O `Billing Service` é o único código autorizado a escrever em `Subscription`/`Invoice`/`Payment`. Só `Entitlement` lê `Subscription`/`Invoice` e decide o que habilitar. Só o resto do produto (RBAC, limites de uso, feature flags por plano) lê `Entitlement` — nunca lê `Payment` diretamente.

## Billing separado de RBAC

RBAC (`Role`/`TenantMembership`/permissões `resource:action`) responde "este USUÁRIO pode fazer X?". Billing/Entitlement responde "este TENANT contratou X?". São perguntas diferentes, decididas por sistemas diferentes:

- RBAC já existe e funciona (ver `docs/legispro/` sobre o modelo atual) — **não será modificado por esta fase nem pela fase de billing**.
- Um usuário pode ter permissão RBAC para uma ação (ex.: "gerar documento com IA") e mesmo assim ser bloqueado porque o TENANT não tem créditos de IA disponíveis (decisão de Entitlement, não de RBAC).
- O ponto de checagem no código de produto deve, no futuro, consultar os dois: RBAC primeiro (o usuário pode fazer isso?), Entitlement depois (o tenant contratou isso / ainda tem saldo?). Nenhum dos dois substitui o outro.

## Modelo de cobrança (o que o plano precisa suportar)

Estrutura pedida, mapeada para o que já existe no schema do LegisPro (nenhum destes campos é criado nesta fase — só o mapeamento conceitual):

| Dimensão                                                  | Métrica de contagem                                                            | Já existe no schema?                                                                                                                                                                           |
| --------------------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Usuários incluídos / adicionais                           | `count(TenantMembership where active)` por tenant                              | Sim — `TenantMembership` já existe (`prisma/schema.prisma`), sem necessidade de novo model para CONTAR usuários; só precisa de um limite/preço por unidade acima do incluído.                  |
| Filiais/CNPJs adicionais                                  | `count(TenantUnit where active)` por tenant                                    | Sim — `TenantUnit` já existe e já tem `document` (CNPJ) e `active`. Mesma lógica: contar, comparar contra o limite do plano.                                                                   |
| Storage adicional                                         | Soma de tamanho de arquivo por tenant (uploads, documentos, anexos)            | Não — precisa de um agregador (provavelmente uma coluna/consulta sobre os modelos de arquivo já existentes, não um novo model de "storage" por si só).                                         |
| Captura de processos por OAB (consumo de integração DJEN) | Contagem de consultas/publicações capturadas no período                        | Parcial — `src/lib/djen/client.ts` já existe (não billing-aware ainda); a integração de consumo é nova.                                                                                        |
| Créditos de IA                                            | Saldo decrementado por uso, resetado/recarregado por ciclo                     | Não existe ainda — nenhuma feature de IA implementada no LegisPro hoje; este item é para quando ela existir.                                                                                   |
| Assinaturas/documentos (ex.: assinatura eletrônica)       | Contagem de documentos assinados/enviados no período                           | Não existe ainda — LegisPro hoje só tem assinatura interna auditada (ver decisão existente de NÃO usar projeto OSS como substituto de provedor jurídico validado, `OPEN_SOURCE_SHORTLIST.md`). |
| Add-ons (avulsos, fora do plano base)                     | Um `AddOnSubscription`-like por tenant, cada um com sua própria vigência/preço | Não existe — proposto abaixo.                                                                                                                                                                  |

Cada dimensão acima é um **limite** (`Plan.limits.X`) comparado contra um **consumo atual** (`Entitlement`/contador). O Billing Service não precisa reimplementar contagem onde a fonte de verdade já existe (`TenantMembership`, `TenantUnit`) — só precisa ler.

## Modelos propostos (conceituais — desenho para a fase de implementação, não schema final)

Nomes ilustrativos, para a fase `LEGISPRO-BILLING-01` refinar:

- **`Plan`** — catálogo (ex.: Starter/Pro/Enterprise), preço base, limites incluídos por dimensão acima.
- **`Subscription`** — vincula um `Tenant` a um `Plan`, com vigência, ciclo (mensal/anual), status (`ACTIVE`/`PAST_DUE`/`CANCELED`/`SUSPENDED` — alinhado com o `Tenant.status` que **já existe** hoje: `ACTIVE|SUSPENDED|CANCELED`).
- **`AddOnSubscription`** — um add-on contratado à parte (ex.: pacote extra de créditos de IA), com sua própria vigência/preço, referenciando a `Subscription` base.
- **`Invoice`** — fato financeiro de um período de cobrança (o que foi cobrado), com `tenantId` **obrigatório** (nunca opcional/fallback — aprendido da revisão de segurança da fase anterior, `DECOUPLE-SEC-02`/`DECOUPLE-DOC-01`), linha(s) do que compõe o valor (plano base + usuários extras + filiais extras + add-ons + consumo do período).
- **`Payment`** — um pagamento no Mercado Pago vinculado a uma `Invoice` (mesmo padrão de `reference: "invoice:<id>"` já auditado em `leadforge_digital`, adaptado para `tenantId` real em vez do `TENANT_ID` fixo encontrado lá).
- **`Entitlement`** — o "o que este tenant pode usar agora", derivado da `Subscription`/`AddOnSubscription` ativas, não do `Payment` diretamente. É a camada que o resto do produto consulta.

## Regras não-negociáveis (carregadas da auditoria de segurança desta fase e da fase de decoupling anterior)

1. **`tenantId` sempre obrigatório**, nunca opcional com fallback para "global"/`null` — o padrão exato que a fase `LEGISPRO-DECOUPLE-01` já corrigiu em `src/lib/documentos/document-repository.ts` deve ser o padrão desde o primeiro commit do billing, não uma correção posterior.
2. **Webhook nunca confia no corpo da requisição** — sempre reconsulta o pagamento autenticado no Mercado Pago antes de mudar qualquer estado (padrão já correto em `leadforge_digital`, ver auditoria).
3. **Todo settlement (baixa de fatura) é uma atualização condicional** (compare-and-swap via `where: {status: PENDING}`), nunca um `update` incondicional — protege contra webhook duplicado e corrida com polling.
4. **Checklist de validação completo antes de aceitar um pagamento como baixa de fatura**: existência, tipo, status nos dois lados, `externalId` bate, `reference` bate, tenant+escopo batem, valor bate em centavos, moeda bate, método bate — réplica do checklist já comprovado em `leadforge_digital` (`settleInvoiceFromApprovedPayment`).
5. **Nenhum dado pessoal/PII de pagador em log** além do necessário, com o mesmo tipo de sanitização (redação por chave + mascaramento por regex) já usada no `pino`/`src/lib/logging/` do LegisPro.
6. **`MERCADOPAGO_ACCESS_TOKEN` e `MERCADOPAGO_WEBHOOK_SECRET` nunca no bundle do cliente, nunca logados** — mesmo padrão de secret-file/env já estabelecido para `JWT_SECRET`/`TOTP_ENCRYPTION_KEY` no LegisPro.
7. **Recorrência é responsabilidade da aplicação, não do `preapproval` nativo do Mercado Pago** — decisão herdada da auditoria (leadforge_digital não usa `preapproval`, e a razão é válida: mais controle, Pix funciona nesse modelo). O Billing Service gera a próxima `Invoice` do período, não delega isso ao MP.

## Explicitamente fora do escopo desta fase

- Nenhum schema Prisma novo.
- Nenhuma rota de API nova.
- Nenhuma dependência instalada.
- Nenhuma decisão de preço/plano comercial (quanto custa cada dimensão) — isso é decisão de negócio, não arquitetura técnica.
- A implementação real, incluindo o desenho final do schema, é `LEGISPRO-BILLING-01`.
