# ADR-0008 — Mercado Pago como provedor principal de billing, entitlement separado de RBAC

**Status:** Aceito (10/09/2026, prioridade estratégica — auditoria e arquitetura apenas; implementação em `LEGISPRO-BILLING-01`)

## Contexto

O LegisPro precisa de billing (plano + usuários adicionais + filiais/CNPJs adicionais + storage + captura de processos por OAB + créditos de IA + assinaturas/documentos + add-ons). Em vez de desenhar do zero, esta fase auditou `leadforge_digital` (repositório separado da mesma organização, `src/lib/pagamentos/**` e módulos adjacentes de faturamento/recorrência), que já opera Mercado Pago em produção há tempo suficiente para ter corrigido bugs reais (gotchas de API documentados em código: status "canceled" vs "cancelled", `data.id` maiúsculo no HMAC do webhook, CPF/CNPJ inválido derrubando Pix, boleto exigindo endereço). Detalhe completo em `docs/legispro/billing/MERCADOPAGO_LEADFORGE_AUDIT.md`.

A auditoria também encontrou o oposto do que seria ideal copiar: a camada de persistência inteira de `leadforge_digital` é single-tenant (`const TENANT_ID = "leadforge"` hardcoded, repetido em 6+ arquivos; "space" é um enum fechado de 4 divisões internas de uma única empresa, não multi-tenancy real). Nada disso pode ser portado como está.

## Decisão

1. **Mercado Pago é o provedor principal de billing do LegisPro.** Classificação: `READY_FOR_FEATURE`, `PRIORITY: HIGH`, `DOMAIN: BILLING` (ver `docs/legispro/OPEN_SOURCE_SHORTLIST.md`, linha #8, atualizada nesta fase). SDKs `mercadopago` (MIT) e `@mercadopago/sdk-react` (Apache-2.0) já aprovados pela política de licenciamento existente (ADR-0006), sem revisão adicional necessária.
2. **Reaproveitar por classificação, não por cópia cega.** Todo componente de `leadforge_digital` foi classificado REUSE/ADAPT/REWRITE/REJECT (tabela completa na auditoria). Em resumo: a lógica STATELESS (verificação de assinatura de webhook, criação de pagamento via Orders API, validação de CPF/CNPJ, geração de idempotency key) é REUSE direto. A lógica de PERSISTÊNCIA/ESCOPO (tudo que grava `tenantId`/"space") é REWRITE obrigatório contra o `Tenant`/`TenantMembership`/`TenantUnit` real do LegisPro.
3. **Recorrência é responsabilidade da aplicação, não do `preapproval` nativo do Mercado Pago** — `leadforge_digital` não usa `preapproval` em nenhum lugar; a recorrência lá é implementada como geração agendada de `Invoice` (cron com flag de idempotência `recurringSpawned`). O LegisPro segue o mesmo caminho: mais controle, Pix funciona nesse modelo, evita as limitações do produto nativo de assinatura do MP.
4. **Pagamento aprovado nunca implica permissão diretamente no webhook.** Fluxo obrigatório: `Webhook validado → Billing Service → Subscription/Invoice/Payment → Entitlement → Tenant Plan/Add-ons/Limits`. Cada seta é uma fronteira de responsabilidade — só o Billing Service escreve fatos financeiros, só o Entitlement decide o que isso habilita, só o resto do produto lê Entitlement (nunca `Payment` diretamente).
5. **Billing fica separado de RBAC.** RBAC responde "este usuário pode fazer X?"; Entitlement responde "este tenant contratou X?". Nenhum dos dois substitui o outro; um ponto de acesso no produto pode precisar checar os dois.
6. **Nenhuma dependência de runtime entre LegisPro e `leadforge_digital`.** Todo reaproveitamento é textual/de padrão — nada é importado, linkado ou referenciado em runtime entre os dois repositórios.
7. **`tenantId` sempre obrigatório desde o primeiro commit do billing** — nunca opcional com fallback global, replicando a correção que `LEGISPRO-DECOUPLE-01` já precisou aplicar retroativamente em `document-repository.ts`. O checklist de validação de settlement (existência/tipo/status/escopo/valor/moeda/método) auditado em `leadforge_digital` deve ser replicado integralmente, não simplificado.

## Consequências

- A fase `LEGISPRO-BILLING-01` (implementação real) começa com uma base auditada em vez de descoberta do zero — schema, checklist de segurança e armadilhas conhecidas já documentados.
- Nenhum código, migração ou dependência foi criado nesta fase — só auditoria e arquitetura (`MERCADOPAGO_LEADFORGE_AUDIT.md`, `BILLING_ARCHITECTURE.md`, este ADR, e a atualização da shortlist OSS).
- Decisões de preço/plano comercial permanecem em aberto — são decisão de negócio, não escopo deste ADR.
- Ver `docs/legispro/billing/MERCADOPAGO_LEADFORGE_AUDIT.md` (auditoria completa, componente a componente) e `docs/legispro/product/BILLING_ARCHITECTURE.md` (proposta de arquitetura) para o detalhamento que fundamenta esta decisão.
