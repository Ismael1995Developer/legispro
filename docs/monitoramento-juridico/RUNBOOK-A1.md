# Runbook — virada para a ingestão central do SIJ (A1/A2)

**Estado (30/11/2026):** Bloco A mesclado na `main` (PR #67, merge `f25448c`), gate aprovado. **Não publicado.** A publicação e a validação operacional ficam com a FORGE, pela seção abaixo.

## Publicação do Bloco A (FORGE)

**O que publicar:** imagem de um commit da `main` igual ou posterior a `f25448c`. A branch `feat/capacidade-infra-100` (memória, CPU e pool do Postgres) **não** faz parte desta publicação e não está na `main`.

**Ordem entre os sistemas** (a mesma do [LEADFORGE-CONTRACT.md](./LEADFORGE-CONTRACT.md#lado-leadforge-feature-063)):

1. LegisPro com o Bloco A, **flag `SIJ_CENTRAL_SYNC` desligada** (comportamento idêntico ao atual).
2. LeadForge com a Feature-063 (PR #632, já na `main` da LeadForge).
3. `LEGISPRO_SEND_SIJ_LIMITS=1` na LeadForge. Antes do passo 1 o LegisPro recusaria as chaves `sijOabs` e `sijRetroMonths`.
4. Custo (R$ 29,90 por OAB ativa) e preços cadastrados no catálogo da LeadForge pela equipe.
5. Virada do A1, pelos "Passos" deste runbook (backfill, conferência, ativação OAB a OAB, só então a flag).

**Banco:** duas migrations aditivas, aplicadas pelo entrypoint no deploy. Backup confirmado antes.

- `20261127120000_sij_central_ingest`
- `20261127180000_sij_activation_flow`

**Configuração do `legispro_app`:**

| Variável                         | No deploy                   | Observação                                                     |
| -------------------------------- | --------------------------- | -------------------------------------------------------------- |
| `SIJ_CENTRAL_SYNC`               | ausente (desligada)         | Só no passo 5 deste runbook                                    |
| `LEGISPRO_PLATFORM_SECRET`       | o mesmo já usado pela ponte | Sem ele as rotas `/api/platform/sij/*` respondem 503           |
| `LEADFORGE_BRIDGE_URL`           | base HTTPS da LeadForge     | Sem ela o pedido de ativação fica PENDING e é reenviado depois |
| `LEADFORGE_SIJ_SUPPORT_FALLBACK` | ausente (reserva ligada)    | `0` desliga a reserva pelo suporte                             |

O cron `sij-activation` (a cada 30 min) já está no `deploy/legispro/docker-compose.yml` da `main`.

**Validação operacional (FORGE):**

- `/api/health` saudável e as duas migrations em `_prisma_migrations`;
- com a flag desligada, o cron do SIJ responde como antes (sem `mode: "central"`);
- `GET /api/platform/sij/oabs` com `x-platform-secret` responde 200;
- o cartão "OABs monitoradas" abre em Configurações → OABs e publicações judiciais;
- um pedido de ativação de teste aparece na fila "Monitoramento LegisPro" da Gestão SaaS da LeadForge.

**Rollback:** imagem anterior. As migrations são aditivas e a imagem anterior ignora as tabelas novas; o nível 2 da tabela "Rollback" abaixo só se for preciso remover o esquema.

## O que muda

| Antes (flag desligada, padrão)                                       | Depois (`SIJ_CENTRAL_SYNC=1`)                                                                |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| O cron lê a janela da conta SIJ **uma vez por escritório**           | O cron lê a janela **uma vez por conta** e distribui                                         |
| Escritório recebe se a OAB está em `User`/`Lawyer` (sem confirmação) | Escritório recebe só com OAB **ACTIVE** em `MonitoredOab`, confirmada pela plataforma        |
| "Sincronizar" do escritório chama o SIJ                              | "Sincronizar" entrega o que já está na área de preparação, **sem chamar o SIJ**              |
| Checkpoint implícito (última execução OK do escritório)              | `SijIngestCheckpoint` por conta; só avança com a janela inteira lida                         |
| Sem medição de chamadas                                              | `SijIngestRun`: chamadas HTTP (com retentativas), páginas, itens, entregas, conflitos, tempo |

**Atenção:** com a flag ligada, escritório sem OAB ACTIVE **deixa de receber** publicações do SIJ. Por isso a ordem abaixo ativa as OABs **antes** de ligar a flag.

## Pré-requisitos

1. Release estável publicada e saudável.
2. Aprovação do Bloco A.
3. Backup confirmado (FORGE).
4. Lista das OABs cadastradas **hoje** na conta SIJ da plataforma, obtida no painel do fornecedor. É ela que autoriza cada ativação.
5. Decisão comercial para cada OAB que apareça em mais de um escritório. Não presumir que o fornecedor aceita uma conta compartilhada entre escritórios clientes (README, pergunta 5).

## Passos

1. **Deploy com a flag desligada.** Migration `20261127120000_sij_central_ingest` (aditiva: 4 tabelas novas, nenhuma alteração em tabela existente). Comportamento idêntico ao atual.
2. **Backfill:** `POST /api/platform/sij/backfill` (`x-platform-secret`). Resposta só com contagens. Idempotente; tudo entra com `sijStatus = NONE`.
3. **Conferência:** `GET /api/platform/sij/oabs?status=NONE` lista UF, número e escritório (slug). Cruzar com a lista do fornecedor (pré-requisito 4).
4. **Ativação, OAB a OAB,** só para as que estão de fato ativas no fornecedor:
   - `POST /api/platform/sij/oabs/:id` com `{"action":"register","actor":"<quem>"}`;
   - depois `{"action":"activate","actor":"<quem>","confirmVendorActive":true}`.

   OAB já ativa em outro escritório é recusada (`OAB_SHARED_REQUIRES_APPROVAL`). Só repetir com `"allowShared":true` depois da decisão comercial.

5. **Ligar a flag:** `SIJ_CENTRAL_SYNC=1` no ambiente do `legispro_app`, e reiniciar o app.
6. **Primeira execução** (cron ou `POST /api/cron/sij-publications`): sem checkpoint, a janela é de 30 dias, a mesma da primeira sincronização de hoje. É idempotente com o que já foi gravado por escritório.

## Fluxo comercial (junto com a virada)

- **Migration:** `20261127180000_sij_activation_flow` (aditiva).
- **Cron:** o `legispro_cron` passa a chamar `sij-activation` a cada 30 min. Isso já está no `deploy/legispro/docker-compose.yml` deste trabalho.
- **Configuração:**
  - `LEADFORGE_BRIDGE_URL` e `LEGISPRO_PLATFORM_SECRET` precisam estar definidos para o chamado ser aberto;
  - sem eles, o pedido fica PENDING e é reenviado quando forem configurados.
- **Retroativo:** só roda com `SIJ_CENTRAL_SYNC=1`, depois da conferência das OABs ativas no fornecedor.

## Verificação

- A resposta do cron traz `mode: "central"`, `status`, `apiCalls`, `pages`, `itemsDelivered`, `itemsUnassigned`, `itemsConflict`, `itemsPending`.
- `SijIngestRun`: uma linha por ciclo; `apiCalls` igual ao número de páginas, mais as retentativas.
- O histórico do escritório (Configurações → Monitoramento jurídico) continua mostrando as execuções (`IntegrationSyncRun`, uma por escritório que recebeu).
- Sinais de atenção:
  - `itemsConflict > 0` (OAB em dois escritórios sem aprovação);
  - item `FAILED` (5 tentativas de gravação);
  - `PARTIAL` repetido com `PAGE_LIMIT` (janela maior que 20 páginas × 500).

## Rollback

| Nível          | Ação                                                                                                                                                                                                                | Efeito                                                                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (sem deploy) | Remover `SIJ_CENTRAL_SYNC` e reiniciar                                                                                                                                                                              | Volta a sincronização por escritório. A janela parte da última execução OK do escritório; os resumos gravados pela ingestão central contam como OK, então não há buraco |
| 2 (esquema)    | `DROP TABLE "SijInboxItem", "SijIngestCheckpoint", "SijIngestRun", "MonitoredOab";` e apagar a linha da migration em `_prisma_migrations`. Só depois do nível 1 e com a imagem anterior, que não conhece as tabelas | Publicações já entregues aos escritórios ficam (são deles)                                                                                                              |

## Retenção e privacidade

- A área de preparação (`SijInboxItem`) guarda o item cru por **120 dias** (`SIJ_INBOX_RETENTION_DAYS`) e é limpa a cada execução.
- Ela não tem `tenantId` e nenhuma rota de escritório a lê. Um teste estático garante isso: `central-sync.static.test.ts`.
- Logs e respostas do cron e da ponte só trazem números, status e (na ponte) UF, número e slug. Nunca texto, nome ou parte.
