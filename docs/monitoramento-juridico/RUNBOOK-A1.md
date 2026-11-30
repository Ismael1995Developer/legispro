# Runbook — virada para a ingestão central do SIJ (A1/A2)

**Estado:** implementado e testado em dev (banco `_test`, SIJ simulado). **Não publicado.** Nada aqui deve ser executado em produção sem a aprovação do Bloco A.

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
- O histórico do escritório (Configurações → SIJ) continua mostrando as execuções (`IntegrationSyncRun`, uma por escritório que recebeu).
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
