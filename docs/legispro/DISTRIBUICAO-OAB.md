# Distribuição por OAB e conclusão do escopo (A5.1B)

## Distribuição

Em **Configurações → Publicações → OABs monitoradas**, cada OAB tem:

- departamento de destino;
- responsável padrão, opcional;
- "sem departamento válido, usar o principal" (ligado por padrão).

O servidor valida o que é salvo:

- o departamento precisa estar ativo e ser do escritório;
- o responsável precisa estar ativo no escritório e ter `processes:VIEW`.

Só o administrador configura, como as demais ações de OAB, e cada mudança fica na auditoria (`OAB_DISTRIBUTION_SET`).

Na ingestão (central e por escritório), cada comunicação **nova** recebe o destino das OABs que cita:

| OABs citadas                         | Resultado                                                |
| ------------------------------------ | -------------------------------------------------------- |
| Uma, ou várias do mesmo departamento | `OAB`: esse departamento; o responsável, quando há um só |
| De departamentos diferentes          | `REVISAO`: sem departamento; só quem vê tudo enxerga     |
| Nenhuma com destino válido           | Sem distribuição: só quem vê tudo enxerga                |

- **O destino é gravado só na criação.** Mudar o destino da OAB vale para o que chegar depois; nada antigo muda de departamento.
- **Processos identificados (A4):** a sugestão consolida o destino das suas comunicações, uma por CNJ.
  - Se tudo vai para o mesmo departamento, fica `OAB`.
  - Se há conflito, fica `REVISAO`.
  - Quem edita todos os processos decide o destino ("Confirmar destino"). Vira `MANUAL`, e a ingestão nunca mais muda essa decisão.
- **Cadastro pelo CNJ (A3):** o formulário sugere o departamento e o responsável da sugestão (`OAB` ou `MANUAL`). A pessoa confirma ao salvar.
  - Nada é cadastrado sozinho.
  - Departamento e responsável de processo existente nunca mudam.
- **Departamento desativado ou excluído:** a OAB cai no principal, se o fallback estiver ligado; senão, fica sem distribuição.

## Escopo: o que mudou

- **Caixa de publicações, "Processos identificados" e consulta pelo CNJ:**
  - comunicação ou sugestão ligada a processo segue o escopo **do processo**;
  - sem processo, aparece pelo departamento de destino (escopo DEPARTMENT) ou pelo responsável (SELF, ASSIGNED, SUBORDINATES e DEPARTMENT, pelos pares);
  - `REVISAO` e sem distribuição ficam só para quem vê tudo;
  - lista, abas e contagens usam o mesmo filtro;
  - detalhe e triagem respondem 404 fora do escopo;
  - vincular exige escopo sobre o processo de destino.
- **Notificações (A5):**
  - "processo identificado" vai exatamente para quem pode ver a sugestão: departamento, responsável, hierarquia e quem vê tudo;
  - a leitura revalida pela mesma regra;
  - deduplicação, preferências e bloqueio de retroativo continuam.
- **Painel inicial:** cada número e cada lista seguem a permissão e o escopo do próprio recurso.
  - Prazos e audiências também exigem o escopo do processo.
  - O financeiro só aparece com `finance:VIEW` em escopo ALL (ou para o administrador).
  - O painel executivo (receita, séries, estimativa) fica para quem vê clientes, processos e financeiro inteiros; para os demais, a tela usa os números operacionais.
- **Widget do DJEN:** exige `processes:VIEW` (antes, só o login). Quem não vê tudo recebe só itens de processos do seu escopo. Sem a permissão, o DJEN nem é consultado.
- **Ações:** ação ligada a processo exige o escopo da ação **e** o do processo, na lista, no detalhe, ao mover, ao trocar o fluxo e ao decidir uma sugestão de etapa. A permissão de ação não abre processo protegido.

## Exportação

- **Por módulo** (clientes, processos, acordos): `VIEW` + **`EXPORT`** do recurso. Vale o recorte mais estreito dos dois escopos.
  - `EXPORT` de Acordos entrou no catálogo; aparece na matriz de cargos e de usuários.
- **Completa:** administrador, ou `data_import_export:EXPORT` + `VIEW` e `EXPORT` com escopo ALL em clientes, processos e acordos.
- **Rentabilidade:** `profitability:VIEW` + `profitability:EXPORT`.
- **Histórico de exportação** (`DataExportBatch`): o texto da busca vira "[informado]", e a lista de ids vira só a contagem.
- **Ninguém ganhou `EXPORT` automaticamente.** O administrador continua exportando tudo, como antes.

### Impacto comercial

Hoje qualquer pessoa da equipe exporta Clientes, Processos e Acordos. Depois da publicação, **só o administrador exporta** até ele conceder `EXPORT` nos cargos ou usuários; o mesmo vale para as exportações de Rentabilidade. Convém avisar os escritórios antes, com o caminho:

> Configurações → Cargos → Exportar.

A mudança fecha um vazamento real (base inteira exportável por qualquer pessoa da equipe). Não afeta o plano nem a cobrança.

## Migração

- Migration **aditiva** `20261204120000_oab_distribution`:
  - colunas novas e nulas em `MonitoredOab`, `CourtPublication` e `ProcessDiscovery`;
  - `usePrimaryFallback` com padrão `true`;
  - índices e CHECKs.
  - A imagem anterior continua funcionando (rollback).
- **Registros antigos** ficam sem distribuição. Por isso, depois da publicação, a caixa e "Processos identificados" de quem **não** vê tudo mostram só o que está ligado a processo do seu escopo, até o backfill.
- **Backfill** (`scripts/organizacao/backfill-distribuicao.ts`): simula por padrão e grava com `--aplicar`.
  - Distribui só comunicação sem distribuição e sem processo.
  - Só com evidência: alguma OAB citada tem departamento **configurado**; o fallback não conta.
  - Conflito vira `REVISAO`.
  - Não toca processo nem sugestão `MANUAL`.
  - É idempotente e imprime só contagens.
  - Fora de banco local, exige `--confirmar=<banco>`.

## Plano de publicação (FORGE)

1. Publicar junto ou depois da A5.1A (#96), que traz departamentos e o backfill de responsabilidade.
2. `prisma migrate deploy`: as duas migrations são aditivas.
3. Rodar o backfill de departamentos da A5.1A (simular, conferir, `--aplicar`).
4. Avisar os administradores sobre a exportação e sobre a configuração das OABs.
5. Com as OABs configuradas pelos escritórios, rodar o backfill da distribuição (simular, conferir, `--aplicar`).
6. **Volta:** a imagem anterior ignora as colunas novas. Não há migration de volta, nem precisa.
