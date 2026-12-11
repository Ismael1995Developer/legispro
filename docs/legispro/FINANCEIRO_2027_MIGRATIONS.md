# Financeiro 2027 — migrations, reconciliação e `tenantId` NOT NULL

Roteiro de aplicação das migrations do financeiro 2027. Nenhuma delas roda em
produção sem autorização explícita. Fórmulas e regras de negócio ficam em
`FINANCIAL_METRICS_CATALOG.md`; a estratégia geral de `tenantId` fica em
`MODELO_DE_DADOS_SAAS.md`.

## 1. Migrations (todas aditivas)

| Ordem | Migration                                             | O que cria                                                                               |
| ----- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 1     | `20261209120000_financeiro_natureza_idempotencia`     | `nature`, datas fiscais, `requestKey`, `externalSource`/`externalId` em `FinancialEntry` |
| 2     | `20261209120100_financeiro_liquidacoes_contas`        | `FinancialSettlement`, `FinancialAccount`, `originalAmount`                              |
| 3     | `20261209120200_financeiro_acordo_direcao_honorarios` | direção e entrada do acordo; honorário sem processo                                      |
| 4     | `20261209120300_financeiro_socios_prolabore`          | sócios, pró-labore, distribuição, configuração                                           |
| 5     | `20261209120400_financeiro_tributario`                | `TaxRuleSet`, `TenantTaxProfile`, `TaxPeriodAssessment`                                  |

Nenhuma faz `UPDATE` em lançamento histórico nem `DROP`. Rollback de código:
voltar a imagem anterior; colunas e tabelas novas ficam sem uso.

## 2. Reconciliação antes e depois

O script é somente leitura e funciona dos dois lados da migration (só consulta
tabelas e colunas que já existem; `schema.missingTables` mostra o que falta).
Imprime só ids, contagens e centavos.

```bash
npx tsx scripts/financeiro-reconciliar.ts > antes.json
npx prisma migrate deploy            # só com autorização
npx tsx scripts/financeiro-reconciliar.ts > depois.json
npx tsx scripts/financeiro-reconciliar.ts --comparar antes.json depois.json
```

`--comparar` sai com código 1 se mudar qualquer total (lançamentos, receita e
despesa pagas, totais por natureza) ou se surgir anomalia nova. Depois de
migration aditiva o esperado é **nenhuma diferença**, com uma exceção prevista:

- Depois da migration 2 a tabela de liquidações existe vazia, então todo
  título pago aparece em `settlementMismatch`. Rode o backfill e reconcilie de
  novo — a anomalia tem de zerar e os totais têm de bater com `antes.json`:

```bash
npx tsx scripts/financeiro-backfill-liquidacoes.ts            # simulação
npx tsx scripts/financeiro-backfill-liquidacoes.ts --apply    # só com autorização
npx tsx scripts/financeiro-reconciliar.ts > depois-backfill.json
npx tsx scripts/financeiro-reconciliar.ts --comparar antes.json depois-backfill.json
```

Anomalias que bloqueiam a continuação: `crossTenantLinks` (liquidação,
pró-labore, distribuição ou apuração apontando para lançamento de outro
escritório), `proLaboreMismatch`, `distributionMismatch`, `paidAboveAmount`.

Ensaio obrigatório em staging com cópia anonimizada antes de produção.

## 3. Regras tributárias

A migration 5 cria as tabelas vazias. Sem regra **publicada**, a estimativa
mostra "dados insuficientes" e pede o percentual do contador. Depois da
revisão do contador:

```bash
npx tsx scripts/tributario-regras.ts                        # simulação
npx tsx scripts/tributario-regras.ts --apply                # grava rascunho/validado
npx tsx scripts/tributario-regras.ts --publish simples_anexo_iv@1
```

Versão publicada não muda; correção é versão nova. Apuração fechada guarda o
snapshot e não é recalculada.

## 4. Plano para `tenantId` NOT NULL no financeiro

Hoje `FinancialEntry.tenantId`, `Agreement.tenantId` e `Contract.tenantId` são
nulos por compatibilidade (Fase 1.1). As tabelas novas já nascem com
`tenantId` obrigatório. Sequência (migration B, autorizada separadamente):

1. Todo `create` de lançamento grava `tenantId` — liquidação acompanhante,
   pró-labore, distribuição, título de imposto e honorário já gravam; a suíte
   `src/lib/financeiro/tenant-isolation.test.ts` cobre as rotas novas.
2. Reconciliação sem `entriesWithoutTenant` e com `withoutTenant = 0` em todos
   os escritórios, por pelo menos um ciclo de deploy.
3. Conferência no banco:

   ```sql
   SELECT 'FinancialEntry' t, count(*) FROM "FinancialEntry" WHERE "tenantId" IS NULL
   UNION ALL SELECT 'Agreement', count(*) FROM "Agreement" WHERE "tenantId" IS NULL
   UNION ALL SELECT 'Contract', count(*) FROM "Contract" WHERE "tenantId" IS NULL;
   ```

4. Migration B: `ALTER TABLE ... ALTER COLUMN "tenantId" SET NOT NULL` nas três
   tabelas, com `schema.prisma` atualizado (`String` sem `?`) no mesmo deploy.
5. Reconciliação antes e depois, como na seção 2.

Rollback da migration B: `ALTER COLUMN "tenantId" DROP NOT NULL` — não perde
dado.

## 5. Arquivos fora do controle de versão

`scripts/*` está no `.gitignore` (com exceções forçadas). Os três scripts deste
roteiro (`financeiro-reconciliar.ts`, `financeiro-backfill-liquidacoes.ts`,
`tributario-regras.ts`) precisam de `git add -f` ou de exceção no
`.gitignore` quando forem versionados.
