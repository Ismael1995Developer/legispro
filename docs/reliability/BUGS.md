# Backlog de bugs, banco e operação

Este backlog cobre bugs de lógica e concorrência (`BUG-`), banco de dados (`DB-`) e operação (`OPS-`). Segurança fica em [SECURITY.md](./SECURITY.md) e desempenho em [PERFORMANCE.md](./PERFORMANCE.md). As convenções de ID, severidade, status e esforço estão no [README.md](./README.md).

Linha de base: `a16a37f` mais o working tree de 26/11/2026. Os itens marcados **[WIP]** estão em código ainda não commitado (espelho ação→agenda da branch `feat/capacidade-painel`). Corrigir esses junto com esse trabalho, não em paralelo.

## Resultado da Fase 3, bloco 2 (27/11/2026)

| ID      | Causa raiz                                                                                                                                                                                                     | Correção (menor delta)                                                                                                                                               | Teste: antes → depois                                                                                                                                         |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BUG-005 | O vínculo automático usava o status lido antes do `UPDATE`; o `WHERE` não repetia `status: "NOVA"`                                                                                                             | Trecho extraído para `refreshSeenPublication`; o "visto em" continua sempre, e o vínculo é um `UPDATE … WHERE status = 'NOVA'` separado, contado só se a linha mudou | Dublê que aplica o `WHERE` contra o estado real: `DESCARTADA` virava `VINCULADA` → preservada                                                                 |
| BUG-006 | A contagem de dependentes ignorava 7 relações de `Process` e 3 de `Client`. As `Restrict` viravam FK/500; as `Cascade` apagavam honorário, parceiro e recebível sem aviso. A contagem rodava fora da transação | Mapa completo das relações (schema); contagem e exclusão na mesma transação; P2003 inesperado → 409                                                                  | Integração: valor do processo e contrato do cliente (FK → 409); honorário e recebível (sumiam → preservados, 409). Exclusão sem vínculos continua funcionando |
| BUG-014 | `signContract` criava a ação com `tx.legalAction.create`, fora do espelho                                                                                                                                      | `mirrorLegalActionOnAgenda(legalAction.id, tenantId, tx)` na transação do contrato                                                                                   | Integração: 0 eventos → 1 evento de prazo com a data da ação; reenvio com a mesma `requestKey` não duplica                                                    |
| BUG-015 | O espelho rodava depois do commit da ação                                                                                                                                                                      | As 4 chamadas (criar, editar, mover, trocar de fluxo) foram para **dentro** da transação, com `tx`                                                                   | Integração com falha simulada no espelho: ação ficava gravada e a edição não era desfeita → nada gravado, edição desfeita                                     |

**Cota de armazenamento (avaliada, sem mudança de código), novo item DB-006 (P3):** os três caminhos (gerar documento, criar modelo, editar modelo) fazem a verificação fora de transação e sem trava. Duas gravações simultâneas no limite passam ambas. O excesso fica limitado a N gravações simultâneas × o tamanho de um documento de texto (KB), contra um teto em GB. Uma trava agora serializaria as gravações de cada escritório atrás do `SUM(octet_length)` caro do PERF-003. **Recomendação:** resolver com o contador incremental do PERF-003 (`UPDATE … SET usado = usado + n WHERE usado + n <= teto`: atômico, sem trava e sem `SUM`), com migration aditiva e backfill, na Fase 8.

## Resultado da Fase 3 (26/11/2026)

Cada bug foi reproduzido com um teste que **falhava** antes da correção. Os de concorrência usam o Postgres real (banco `_test`).

| ID      | Causa raiz                                                                                                                                                 | Correção (menor delta)                                                                                                                                                                                                                                           | Teste: antes → depois                                                                                                                                                              | Resíduo                                                                                                                                                                                                          |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BUG-001 | `requestKey` era `@unique` no schema, mas nunca recebida nem gravada                                                                                       | Schema aceita `requestKey`; `signContract` grava e, em P2002 da chave, devolve o contrato **do mesmo escritório** (outro escritório → 409); `ContratoForm` gera uma chave por tentativa; AuditLog com `tenantId`                                                 | 5 envios simultâneos: 5 contratos/5 processos → 1/1; reenvio → mesmo contrato; chave de outro escritório: aceita → 409                                                             | BUG-014                                                                                                                                                                                                          |
| BUG-002 | Contagem e inserção em comandos separados, sem trava; reativar e desarquivar não passavam pela cota; vaga contava usuário desativado                       | `lockTenantQuota`/`withQuotaLock` (`pg_advisory_xact_lock` por escritório e recurso) com recontagem **na mesma transação** em criação de usuário, reativação, criação de processo, desarquivamento e pré-processo do contrato; vaga não conta usuário `INACTIVE` | 6 usuários simultâneos com 2 vagas: 6 → 2; 5 processos com limite 2: 5 → 2; desarquivar e assinar contrato no limite: aceitos → 403; inativo libera vaga; reativar no limite → 403 | Cota de **armazenamento** ainda é check-then-insert (impacto pequeno; resolver com o contador do PERF-003). Decisão a confirmar: `SUSPENDED` continua ocupando vaga                                              |
| BUG-003 | Espelho fazia busca-e-cria; o UNIQUE de `legalActionId` estourava em P2002                                                                                 | `upsert` pela chave única (`INSERT … ON CONFLICT`)                                                                                                                                                                                                               | 6 espelhamentos simultâneos: P2002 → 0 erros, 1 evento                                                                                                                             | BUG-015                                                                                                                                                                                                          |
| BUG-004 | `cancelReminders` usava o `prisma` global                                                                                                                  | Parâmetro `db`; o espelho passa a transação                                                                                                                                                                                                                      | Rollback do chamador: lembrete `CANCELED` → `PENDING`                                                                                                                              | —                                                                                                                                                                                                                |
| BUG-007 | Busca-e-cria sem serialização e sem UNIQUE                                                                                                                 | Conversão em transação com `pg_advisory_xact_lock(70070, leadId)`; **sem migration**                                                                                                                                                                             | 8 conversões simultâneas: 7 clientes → 1                                                                                                                                           | O `UNIQUE(convertedFromLeadId)` fica para depois de rodar `scripts/reliability/detectar-duplicatas.sql` em produção: com duplicatas antigas, a migration falharia no deploy e o app entraria em loop de reinício |
| BUG-012 | Revogação em ms contra `iat` em segundos truncados. **Intencional:** revogar as OUTRAS sessões (comentário da rota). **Não intencional:** derrubar a atual | `changeOwnPassword` devolve o instante; o cookie novo nasce com `iat` = teto desse instante (`setSessionCookie({ issuedAfter })`). A comparação continua estrita                                                                                                 | Cookie novo no mesmo segundo: recusado → aceito; token antigo do mesmo segundo continua recusado                                                                                   | —                                                                                                                                                                                                                |
| BUG-013 | Contador sem `legalActionId: { not: null }` (a lista tinha)                                                                                                | Filtro igual ao da lista                                                                                                                                                                                                                                         | Teste do repositório: sem o filtro → com o filtro                                                                                                                                  | —                                                                                                                                                                                                                |

**Novos itens:**

- **BUG-014:** a ação criada pelo `signContract` (`tx.legalAction.create`) não passa pelo espelho da agenda. A regra "toda ação com prazo está na agenda" não vale para ela. Corrigir junto com o WIP.
- **BUG-015:** em `acoes/repository.ts`, o espelho roda depois do commit da ação. Com o `upsert`, a causa principal de falha acabou, mas um erro raro no espelho ainda deixa a ação salva sem o evento e responde 500. Levar o espelho para dentro da transação (WIP).
- **OPS-010:** as suítes `mt1`, `tenant-isolation` e `tenant-admin-real` dependem do backfill da Fase 1.1 (escritório `karine`), e o `overview` exige `TZ=UTC`. O `mt3` usava o id fixo 1 (corrigido), e a limpeza do `demo-entry` não apagava `SystemOption` (corrigido). O preparo do banco `_test` está documentado em TESTING.md. O ideal é cada suíte criar os próprios dados.

## Resumo

| ID      | Sev. | Módulo             | Título                                                                            | Confiança  | Status                                         |
| ------- | ---- | ------------------ | --------------------------------------------------------------------------------- | ---------- | ---------------------------------------------- |
| BUG-001 | P1   | Contratos          | Assinatura de contrato não é idempotente                                          | Confirmado | **Corrigido** (Fase 3)                         |
| BUG-002 | P1   | Planos/cotas       | Cota checada fora da transação; desarquivar fura a cota; assento nunca é liberado | Confirmado | **Corrigido** (Fase 3; armazenamento pendente) |
| BUG-003 | P1   | Agenda [WIP]       | Espelho ação→agenda: find+create fora da transação                                | Confirmado | **Corrigido** (Fase 3; resíduo BUG-015)        |
| BUG-004 | P1   | Agenda [WIP]       | `cancelReminders` ignora a transação do chamador                                  | Confirmado | **Corrigido** (Fase 3)                         |
| BUG-005 | P1   | Monitoramento      | Sync SIJ pode sobrescrever triagem humana                                         | Confirmado | **Corrigido** (Fase 3/2)                       |
| BUG-006 | P1   | Processos/Clientes | Exclusão gera 500 ou apaga honorários em cascata                                  | Confirmado | **Corrigido** (Fase 3/2)                       |
| BUG-007 | P1   | CRM/Clientes       | Converter lead em cliente duplica o cliente                                       | Confirmado | **Corrigido** (Fase 3; UNIQUE pendente)        |
| OPS-004 | P1   | Infra              | Backup de produção nunca executado ou verificado                                  | Hipótese   | Hipótese (script de evidência pronto)          |
| BUG-008 | P2   | Agenda [WIP]       | Evento espelhado não vai ao Google; excluir a ação deixa órfão                    | Confirmado | Aberto                                         |
| BUG-009 | P2   | Clientes           | Sem unicidade de CPF/CNPJ por escritório                                          | Confirmado | Aberto                                         |
| BUG-010 | P2   | Monitoramento      | Sync SIJ pode ficar preso em PARTIAL                                              | Hipótese   | Hipótese                                       |
| BUG-011 | P2   | Notificações       | Cron de lembretes responde 200 com falhas; dedupe `pub:1` casa `pub:10`           | Confirmado | Aberto                                         |
| BUG-012 | P2   | Auth               | Trocar a própria senha derruba a sessão recém-emitida                             | Confirmado | **Corrigido** (Fase 3)                         |
| BUG-013 | P2   | Dashboard [WIP]    | Contador de prazos de ação vencidos inclui eventos que não são de ação            | Confirmado | **Corrigido** (Fase 3)                         |
| DB-001  | P2   | Migrations         | Migration nova com timestamp anterior a uma já commitada                          | Confirmado | Analisado: **não renomear** (Fase 2.1)         |
| DB-002  | P2   | Banco/LGPD         | Tabelas sem retenção; dados pessoais de importação guardados sem prazo            | Confirmado | Aberto                                         |
| DB-003  | P2   | Multi-tenancy      | 26 models com `tenantId` nulo; UNIQUE com tenant nulo não protege                 | Confirmado | Aberto                                         |
| OPS-001 | P2   | E-mail             | Envio síncrono, sem timeout, transport novo por chamada                           | Confirmado | Aberto                                         |
| OPS-002 | P2   | Observabilidade    | Sem request-id; a maior parte dos logs não passa pela redação                     | Confirmado | Aberto                                         |
| OPS-003 | P2   | CI                 | Sem varredura de segurança (segredos, dependências, imagem)                       | Confirmado | Aberto                                         |
| DB-004  | P3   | Migrations         | Migrations históricas com `DELETE FROM` incondicional                             | Hipótese   | Hipótese                                       |
| DB-005  | P3   | Multi-tenancy      | Isolamento só por `where` em cada query; sem RLS ou guarda no client              | Confirmado | Aberto                                         |
| OPS-005 | P3   | Plataforma         | `accessBlockForUser` libera o acesso se a leitura falhar                          | Confirmado | Aberto                                         |
| OPS-006 | P3   | Jobs               | Agendador sequencial sem alerta de falha                                          | Confirmado | Aberto                                         |
| OPS-007 | P3   | Capacidade         | Histórico de capacidade só grava quando a LeadForge consulta                      | Confirmado | Aberto                                         |
| OPS-008 | P3   | Infra              | Réplica única e estado em memória perdido a cada deploy                           | Confirmado | Aberto                                         |
| OPS-009 | P3   | Manutenção         | Código morto e dependências sem uso                                               | Confirmado | Aberto                                         |

Itens novos da Fase 3 (26/11/2026):

| ID      | Sev. | Módulo                 | Título                                                                         | Confiança           | Status                                    |
| ------- | ---- | ---------------------- | ------------------------------------------------------------------------------ | ------------------- | ----------------------------------------- |
| BUG-014 | P2   | Contratos/Agenda [WIP] | Ação "Protocolar inicial" nascida do contrato não é espelhada na agenda        | Confirmado          | **Corrigido** (Fase 3/2)                  |
| BUG-015 | P2   | Ações/Agenda [WIP]     | Espelho ação→agenda roda depois do commit da ação                              | Confirmado          | **Corrigido** (Fase 3/2)                  |
| OPS-010 | P3   | Testes                 | Testes de integração dependiam de dados semeados, id fixo e limpeza incompleta | Confirmado          | Parcial (Fase 2.1)                        |
| DB-006  | P3   | Planos/cotas           | Cota de armazenamento: verificação fora de transação (excesso pequeno)         | Avaliado (Fase 3/2) | Aberto — resolver com o PERF-003 (Fase 8) |

---

## P1

### BUG-001 — Assinatura de contrato não é idempotente

- **Módulo:** Contratos · **Categoria:** Duplicidade de registros · **Severidade:** P1 · **Status:** Aberto · **Esforço:** M
- **Evidência:**
  - `prisma/schema.prisma:1041-1044` declara `Contract.requestKey String? @unique` como a garantia de que "repetir a mesma confirmação nunca cria um segundo contrato".
  - `src/lib/contracts/repository.ts:108-121` (`signContract`) cria o contrato sem gravar `requestKey`. Nenhum arquivo em `src/` grava esse campo em Contract.
  - Mesma função: `recordAudit` sai sem `tenantId` (`:122-131`, e de novo mais abaixo); o pré-processo `pre_protocolo` é criado direto (`:136`) sem `assertActiveProcessSlot`; a LegalAction com prazo é criada sem passar pelo espelho da agenda.
- **Impacto:**
  - Duplo clique ou reenvio cria dois contratos, dois pré-processos, duas ações e dois lembretes.
  - O AuditLog fica com tenant nulo, invisível na auditoria do escritório.
  - A cota paga de processos é furada.
- **Correção proposta:**
  1. O cliente envia um `requestKey` (UUID gerado ao abrir o formulário).
  2. `signContract` grava a chave e trata P2002 nesse campo como "já assinado", devolvendo o contrato existente.
  3. Passar `tenantId` nos `recordAudit`.
  4. Chamar a checagem de cota dentro da transação.
  5. Usar o caminho de criação de ação que espelha na agenda.
- **Validação:** teste de integração com duas chamadas `signContract` concorrentes com a mesma chave resulta em 1 contrato, 1 processo e 1 ação. AuditLog com `tenantId` preenchido. Escritório no limite de processos recebe erro de cota.

### BUG-002 — Cotas do plano: corrida, bypass e assento nunca liberado

- **Módulo:** Planos/Licenças · **Categoria:** Condição de corrida / Estado inconsistente · **Severidade:** P1 · **Status:** Aberto · **Esforço:** G
- **Evidência:**
  - `src/lib/modules/quotas.ts:35-76`: contagem e inserção em comandos separados, sem lock e em READ COMMITTED.
  - `src/lib/users/repository.ts:358`: checagem de assento antes, e fora, da transação de criação (`:375`).
  - `src/lib/processos/process-repository.ts:391-430`: `updateProcess` deixa `arquivado → em_andamento` sem checar cota.
  - `TenantMembership.active` é criado `true` (`users/repository.ts:400`) e nenhum código em `src/` o atualiza (não existe `tenantMembership.update`).
- **Impacto:**
  - Requisições simultâneas passam do limite contratado.
  - Desarquivar burla o limite de processos.
  - Usuário inativado continua ocupando assento para sempre, então o cliente paga por assento que não usa ou fica bloqueado.
- **Correção proposta:**
  - Fazer a checagem e a inserção na mesma transação, com `pg_advisory_xact_lock(hash(tenantId, 'quota:<recurso>'))`, sem Redis (o Postgres é a fonte da verdade).
  - Checar a cota na transição de arquivado para ativo.
  - Na inativação ou suspensão do usuário, marcar `TenantMembership.active=false`, ou contar assento por `User.status`.
- **Validação:**
  - Teste de integração com N criações concorrentes no limite L, terminando com exatamente L registros.
  - Teste de desarquivar no limite, que deve falhar.
  - Teste de inativar usuário, que deve liberar o assento.

### BUG-003 — [WIP] Espelho ação→agenda fora da transação e com find+create

- **Módulo:** Agenda/Ações · **Categoria:** Condição de corrida · **Severidade:** P1 · **Status:** Aberto · **Esforço:** M
- **Evidência:**
  - `src/lib/acoes/repository.ts:453-498` (e `:600-603`, `:699-702`, `:823-826`): o espelho roda depois do commit de `runInTransaction`.
  - `src/lib/agenda/action-sync.ts:65-119`: `findFirst` e depois `create`, em vez de `upsert` por `legalActionId` (que é `@unique` na migration `20261125210000`).
- **Impacto:**
  - Dois salvamentos simultâneos da mesma ação: o segundo recebe P2002 e `handleApiError` devolve 500, embora a ação já esteja salva.
  - Nos caminhos que passam `tx` (`publicacoes/rules.ts:405`, `publicacoes/repository.ts:511,620`), a P2002 aborta a transação inteira do Postgres.
- **Correção proposta:** `upsert({ where: { legalActionId } })` dentro da mesma transação da ação, ou espelho chamado com o `tx`.
- **Validação:** teste com duas gravações concorrentes da mesma ação resulta em 1 evento e nenhum 500. Teste de regra de publicação com prazo não aborta.

### BUG-004 — [WIP] `cancelReminders` ignora a transação do chamador

- **Módulo:** Agenda/Notificações · **Categoria:** Estado inconsistente · **Severidade:** P1 · **Status:** Aberto · **Esforço:** P
- **Evidência:** `src/lib/agenda/reminder-repository.ts:83-91` usa o `prisma` global. É chamada de `src/lib/agenda/action-sync.ts:76,122` mesmo quando o chamador está dentro de `tx`.
- **Impacto:**
  - Se a transação externa sofrer rollback, o evento volta, mas os lembretes ficam CANCELED e o prazo deixa de ser avisado.
  - Também ocupa uma segunda conexão do pool enquanto a transação segura a primeira (risco de esgotar o pool sob carga).
- **Correção proposta:** aceitar `db: Prisma.TransactionClient` opcional, no mesmo padrão de outros repositórios.
- **Validação:** teste unitário com `tx` mockado garante que `cancelReminders` usa o `tx`. Teste de integração com rollback mantém os lembretes PENDING.

### BUG-005 — Sync SIJ pode sobrescrever triagem humana

- **Módulo:** Monitoramento (publicações) · **Categoria:** Condição de corrida / Perda de informação · **Severidade:** P1 · **Status:** Aberto · **Esforço:** P
- **Evidência:** `src/lib/publicacoes/sync.ts:472-489`. `linkNow` é calculado com o `status` lido antes (`current.status === "NOVA"`), mas o `updateMany` filtra só `{ id, tenantId }`. O cabeçalho do arquivo promete "nunca desfaz trabalho humano".
- **Impacto:** se alguém triar a publicação entre a leitura e o update (janela durante um sync de até 20 páginas), a decisão humana é trocada por `VINCULADA` ao processo sugerido. A probabilidade é baixa, mas a perda é silenciosa.
- **Correção proposta:** pôr `status: "NOVA"` no `where` quando `linkNow`. Se `count === 0`, não contar como vinculada.
- **Validação:** teste unitário que simula a mudança de status entre a leitura e o update; a publicação mantém o status humano.

### BUG-006 — Excluir processo ou cliente: 500 por FK, ou cascata silenciosa

- **Módulo:** Processos/Clientes · **Categoria:** Tratamento de erros / Perda de informação · **Severidade:** P1 · **Status:** Aberto · **Esforço:** M
- **Evidência:**
  - `src/lib/processos/process-repository.ts:578-604` (`countProcessDependents`) não conta ProcessValue, JudicialEvent e WorkflowInstance (`onDelete: Restrict`, `schema.prisma:2938, 2692, 2557`). Também não conta FeeConfiguration, SuccumbencyFee e ProcessPartnerLawyer (`Cascade`, `:1919, 1955, 1983`).
  - `src/lib/clientes/client-repository.ts:153-177` não conta Contract (`Restrict`, `:1024`).
  - Nos dois casos, a checagem roda fora da transação do delete.
- **Impacto:** a exclusão falha com P2003, que chega como 500 genérico. Ou apaga em cascata a configuração de honorários sem aviso, o que é perda de dado financeiro.
- **Correção proposta:** incluir as relações na contagem, rodar contagem e delete na mesma transação, e mapear P2003 para 409 com mensagem clara.
- **Validação:** testes de integração com processo com honorário e com valor, e cliente com contrato, recebendo 409 com mensagem, sem nada apagado.

### BUG-007 — Converter lead em cliente duplica o cliente

- **Módulo:** CRM/Clientes · **Categoria:** Duplicidade de registros · **Severidade:** P1 · **Status:** Aberto · **Esforço:** P
- **Evidência:** `src/lib/clientes/client-repository.ts:253-278` faz find e depois create. `prisma/schema.prisma:851` tem `convertedFromLeadId Int?` sem `@unique`, enquanto o vizinho `convertedFromBookingId` tem.
- **Impacto:** duplo clique gera dois clientes para o mesmo lead, com histórico dividido e relatórios errados.
- **Correção proposta:** migration com `@unique` em `convertedFromLeadId`, precedida de um script que **lista** as duplicatas existentes (não apaga), e tratamento de P2002 como "já convertido".
- **Validação:** teste com duas conversões concorrentes resulta em 1 cliente. A migration roda no Postgres paralelo com dados sintéticos duplicados e falha de forma controlada, com instrução.

### OPS-004 — Backup de produção nunca executado ou verificado (Hipótese)

- **Módulo:** Infra · **Categoria:** Perda de informações · **Severidade:** P1 (vira P0 se confirmado) · **Status:** Hipótese · **Esforço:** M
- **Evidência:** `docs/legispro/BACKUP_E_RESTORE.md` é só um plano (pg_dump diário, GPG, off-site). Nenhum script, cron ou container de backup no repositório. Não há confirmação de que exista backup na VPS.
- **Impacto:** perda do disco ou do volume `legispro_pg_data` significa perda total dos dados jurídicos dos escritórios.
- **Investigação (Fase 2, 26/11/2026):** esta máquina não tem acesso configurado à VPS (sem host SSH configurado). Não houve conexão nem tentativa. O script somente leitura `scripts/reliability/coletar-evidencias-vps.sh` coleta na VPS: crons e timers com `pg_dump`/backup, arquivos de dump dos últimos 30 dias, volume e tamanho do banco. Falta o operador rodá-lo e anexar a saída em `private/`. Verificar também no painel da Hostinger se há snapshot automático da VPS (não aparece de dentro dela).
- **Correção proposta:** se não existir rotina de backup, a Fase 8 implementa pg_dump diário criptografado, cópia off-site e teste de restore mensal.
- **Validação:** restore de um dump num Postgres isolado, com contagens de tabela batendo.

---

## P2

### BUG-008 — [WIP] Evento espelhado não vai ao Google; excluir a ação deixa órfão

- **Módulo:** Agenda/Integrações · **Categoria:** Sincronização · **Severidade:** P2 · **Status:** Aberto · **Esforço:** M
- **Evidência:**
  - Editar o evento na agenda faz push ao Google (`agenda-event-repository.ts:296-325`), mas as atualizações e cancelamentos vindos do espelho só tocam o banco (`action-sync.ts:99-119`).
  - `deleteLegalAction` (`acoes/repository.ts:830-857`) apaga o AgendaEvent por cascata (`schema.prisma:1236`) sem remover do Google.
- **Impacto:** o Google Calendar mostra prazo antigo ou já excluído, e o pull pode reimportar o evento como duplicata.
- **Correção proposta:** o espelho chama o mesmo push e delete do Google que a edição manual (fora da transação, com tolerância a falha).
- **Validação:** teste com client Google mockado: alterar prazo e excluir ação disparam update e delete.

### BUG-009 — Sem unicidade de CPF/CNPJ por escritório

- **Módulo:** Clientes · **Categoria:** Duplicidade / Validação · **Severidade:** P2 · **Status:** Aberto (depende de decisão de produto) · **Esforço:** M
- **Evidência:** `prisma/schema.prisma:899-900` tem só índices simples em cpf/cnpj. `createClient` (`client-repository.ts:117-127`) não checa duplicidade.
- **Impacto:** clientes duplicados, histórico dividido e risco de enviar comunicação ao registro errado.
- **Correção proposta:** decidir com o produto (pode existir caso legítimo). Recomendado: unique parcial `(tenantId, cpf) WHERE cpf IS NOT NULL`, com aviso na UI antes de criar.
- **Validação:** teste: criar cliente com CPF já existente no escritório gera conflito. O mesmo CPF em outro escritório é permitido.

### BUG-010 — Sync SIJ pode ficar preso em PARTIAL (Hipótese)

- **Módulo:** Monitoramento · **Categoria:** Tratamento de erros · **Severidade:** P2 · **Status:** Hipótese · **Esforço:** M
- **Evidência:** `src/lib/publicacoes/sync.ts:415` usa `create` após prefetch por página, não `upsert`. Item repetido entre páginas vira erro de item (`:516-520`), e só run OK avança a janela (`:104`).
- **Impacto:** se confirmado, todo run relê até 90 dias e 10 mil itens, gastando tempo de cron, pool e API do SIJ.
- **Correção proposta:** confirmar com os dados de `IntegrationSyncRun` (status e erros) em homologação. Se confirmado, usar `upsert` ou `createMany skipDuplicates`.
- **Validação:** teste com fixture de duas páginas contendo o mesmo item; o run termina OK.

### BUG-011 — Cron de lembretes responde 200 com falhas; dedupe por `contains`

- **Módulo:** Notificações · **Categoria:** Tratamento de erros · **Severidade:** P2 · **Status:** Aberto · **Esforço:** P
- **Evidência:**
  - `src/app/api/cron/agenda-reminders/route.ts:65-76`: só falha de tenant conta. Lembretes que viram FAILED (por exemplo, SMTP ausente, `reminder-repository.ts:199-227`) não alteram o status HTTP.
  - `src/lib/publicacoes/notify-responsible.ts:65`: `description: { contains: mark }`, então `pub:1` casa `pub:10`. O catch final engole o erro sem log.
- **Impacto:** lembretes de prazo não saem e ninguém percebe. Notificação de publicação suprimida por falso positivo.
- **Correção proposta:** o cron devolve contadores (`sent/failed`) e um status 207/500 quando houver falha, para o agendador logar. Marca com delimitador (`[pub:1]`) ou campo dedicado. Logar o erro no catch.
- **Validação:** teste unitário com 1 lembrete falho: a resposta acusa a falha. Teste de dedupe com `pub:1` e `pub:10` notifica ambos.

### BUG-012 — Trocar a própria senha derruba a sessão recém-emitida

- **Módulo:** Auth · **Categoria:** Bug de lógica · **Severidade:** P2 · **Status:** Aberto · **Esforço:** P
- **Evidência:**
  - `src/lib/users/repository.ts:666` grava `sessionsInvalidatedAt: new Date()`, com precisão de milissegundos.
  - Em seguida, `src/app/api/painel/perfil/senha/route.ts:40` emite um novo token, cujo `iat` está em segundos truncados.
  - `src/lib/auth.ts:225-229` rejeita quando `sessionsInvalidatedAt.getTime() > iat * 1000`. No mesmo segundo, `iat*1000` é menor que o instante gravado.
- **Impacto:** depois de trocar a senha, a pessoa é deslogada na próxima requisição na grande maioria das vezes. Também atinge o primeiro acesso com `mustChangePassword`.
- **Correção proposta:** comparar em segundos (`Math.floor(getTime()/1000) > iat`), ou gravar o instante truncado ao segundo.
- **Validação:** teste unitário com relógio fixo: token emitido no mesmo segundo da invalidação é aceito, e token anterior é rejeitado.

### BUG-013 — [WIP] Contador de prazos de ação vencidos conta eventos que não são de ação

- **Módulo:** Dashboard · **Categoria:** Bug de lógica · **Severidade:** P2 · **Status:** Aberto · **Esforço:** P
- **Evidência:** a mudança não commitada em `src/lib/dashboard/repository.ts` (`prazosDaAcaoVencidos`) não filtra `legalActionId: { not: null }`, então eventos PRAZO manuais e do Google entram na conta.
- **Impacto:** o cartão do dashboard mostra um número maior que o real.
- **Correção proposta:** adicionar o filtro, se a intenção for "só prazos de ação". Confirmar a intenção com quem está fazendo o WIP.
- **Validação:** teste do repositório com 1 evento de ação e 1 manual, ambos vencidos, retorna 1.

### DB-001 — Migration nova com timestamp anterior a uma já commitada

- **Módulo:** Migrations · **Categoria:** Estado inconsistente · **Severidade:** P2 · **Status:** Analisado: não renomear (Fase 2.1); prevenção no CI pendente · **Esforço:** P
- **Evidência:**
  - `prisma/migrations/20261125210000_agenda_event_legal_action/` (não commitada) é anterior a `20261126013000_capacity_sample` (já commitada).
  - Em 26/11, `prisma migrate status` no banco de dev local mostrou a do WIP **aplicada** e a `capacity_sample` **pendente**, que é exatamente o histórico fora de ordem.
  - No banco paralelo, as duas estavam pendentes e foram aplicadas em ordem sem erro.
- **Impacto:** `migrate deploy` aplica migrations pendentes independentemente da ordem, mas ambientes onde a de 26/11 já rodou ficam com histórico fora de ordem, e `migrate dev` pode acusar drift.
- **Análise (Fase 2.1, 26/11/2026):**
  - A `capacity_sample` já está na `origin/main` (publica `:latest`), então produção provavelmente já a aplicou, e a do WIP chegará **fora de ordem**.
  - **Simulação** num banco descartável: aplicar todas menos a do WIP (estado de produção), depois a do WIP. `migrate status` acusa 1 pendente; `migrate deploy` aplica sem erro; status final limpo; `migrate diff` contra o `schema.prisma`: **sem diferença**.
  - **Dependências:** nenhuma entre as duas (coluna/índice em `AgendaEvent` × tabela `CapacitySample`).
  - **Carga de dados da migration do WIP:** `INSERT … SELECT` das ações com prazo. Escritório vem da própria ação; ações sem escritório ficam de fora; idempotente (`NOT EXISTS` + índice único). Não cria lembretes para os eventos gerados (comportamento a confirmar com o WIP).
- **Decisão:** **não renomear** (já aplicada no banco de dev local; renomear mudaria o histórico e o checksum). Sem reset. Compatível com dev (rodar `prisma migrate deploy` para aplicar a `capacity_sample` pendente), CI (banco novo aplica em ordem) e produção (deploy aplica a pendente).
- **Prevenção:** na Fase 11, checagem no CI que recusa migration nova com timestamp anterior à última da `main`.
- **Validação:** `prisma migrate deploy` num banco que já tem a de 26/11 aplicada, depois `prisma migrate status` limpo.

### DB-002 — Tabelas sem retenção; dados pessoais de importação guardados sem prazo

- **Módulo:** Banco/LGPD · **Categoria:** Crescimento de tabelas / Retenção · **Severidade:** P2 · **Status:** Aberto · **Esforço:** G
- **Evidência:**
  - Só três tabelas são podadas: WebVitalSample (`web-vitals/repository.ts:63-77`), CapacitySample (`runtime/capacity-history.ts:56`) e leads não convertidos (`crm/retention.ts`).
  - Sem retenção: AuditLog, Reminder (SENT), IntegrationSyncRun, MarketingSyncLog, LegalActionStageHistory, CourtPublication (`payload`), LeadEvent e **DataImportRow.rawData** (CPF e dados pessoais da planilha importada).
  - AuditLog tem índice só em `[tenantId]`, sem `[tenantId, createdAt]`.
- **Impacto:** as tabelas crescem sem limite (custo e lentidão de backup e consultas). Guardar planilha com CPF sem prazo contraria a minimização da LGPD (art. 6º, III).
- **Correção proposta:** política de retenção por tabela, decidida com o dono do produto (prazos legais de guarda de auditoria). Job de poda idempotente em lotes, e índice `[tenantId, createdAt]` no AuditLog.
- **Validação:** o job de poda roda no Postgres paralelo com dados sintéticos antigos e apaga só o que está fora da janela. `EXPLAIN` da listagem de auditoria usa o índice novo.

### DB-003 — 26 models com `tenantId` nulo

- **Módulo:** Multi-tenancy · **Categoria:** Integridade / Isolamento · **Severidade:** P2 · **Status:** Aberto · **Esforço:** G
- **Evidência:** `grep -c "tenantId *String?" prisma/schema.prisma` retorna 26 (Client, Process, Contract, AgendaEvent, FinancialEntry, LegalAction, AuditLog...), com o comentário "nullable até backfill". Os `@@unique([tenantId, externalCode])` não protegem linhas com tenant nulo, porque o Postgres trata NULLs como distintos. Repositórios aceitam `tenantId: string | null` e retiram o filtro quando ele é nulo (ver SEC-012).
- **Impacto:** risco latente de linha sem dono e de unicidade ineficaz.
- **Correção proposta:**
  1. Medir quantas linhas têm `tenantId IS NULL` (consulta só de leitura, em homologação ou réplica).
  2. Backfill.
  3. `NOT NULL` por migration, tabela a tabela.
- **Validação:** contagem de nulos igual a 0 e migration `SET NOT NULL` aplicada no Postgres paralelo.

### OPS-001 — E-mail síncrono, sem timeout, transport novo por chamada

- **Módulo:** Notificações/E-mail · **Categoria:** Falha operacional / Desempenho · **Severidade:** P2 · **Status:** Aberto · **Esforço:** M
- **Evidência:** `src/lib/email/mailer.ts:77-87` cria `nodemailer.createTransport` a cada envio, sem `connectionTimeout`/`socketTimeout`. `website/booking` e `painel/agendamentos/[id]` criam os próprios transports.
- **Impacto:** um SMTP lento segura a requisição HTTP, o worker do Node e, se estiver dentro de transação, a conexão do pool.
- **Correção proposta:** transport único com pool e timeouts (5–10 s). Mais adiante (Fase 7), envio por fila.
- **Validação:** teste com SMTP falso que não responde: a chamada falha em menos de 10 s.

### OPS-002 — Sem request-id; a maior parte dos logs não passa pela redação

- **Módulo:** Observabilidade · **Categoria:** Observabilidade / Logs sensíveis · **Severidade:** P2 · **Status:** Aberto · **Esforço:** M
- **Evidência:** nenhuma ocorrência de `x-request-id` em `src/`. O logger pino com redação (`src/lib/logging/logger.ts`, `redact.ts`) é usado por cerca de 3 arquivos; o resto usa `console.*`.
- **Impacto:** é impossível correlacionar um erro do usuário com o log, e existe risco de dado pessoal em log.
- **Correção proposta:** gerar `x-request-id` no `middleware.ts` (ou aceitar o do proxy, se válido) e propagar. Adotar o logger pino em `handleApiError` e nas rotas críticas.
- **Validação:** resposta com `x-request-id`, o mesmo id na linha de log, e teste do `redact` com CPF, e-mail e token.

### OPS-003 — Sem varredura de segurança no CI

- **Módulo:** CI · **Categoria:** Dependências vulneráveis / Exposição de segredos · **Severidade:** P2 · **Status:** Aberto · **Esforço:** M
- **Evidência:** `.github/workflows/ci.yml` não roda `npm audit`, gitleaks, semgrep nem trivy. Não há `.github/dependabot.yml`.
- **Correção proposta:** Fases 4 (Semgrep), 5 (Trivy) e 11 (CI). Primeiro rodar localmente via Docker, com o código sem sair da máquina. Depois, adicionar ao CI de forma não bloqueante, até zerar o passivo.
- **Validação:** relatório inicial em `private/` e CI com os passos verdes.

---

## P3

### DB-004 — Migrations históricas com `DELETE FROM` incondicional (Hipótese)

- **Módulo:** Migrations · **Categoria:** Perda de informações · **Severidade:** P3 · **Status:** Hipótese · **Esforço:** P
- **Evidência:** `20261112170000_publications_per_tenant` e `20261112180000_workflow_per_tenant` apagam CourtPublication, IntegrationSyncRun, WorkflowInstance e JudicialEvent, supondo que essas tabelas estavam vazias.
- **Impacto:** se em algum ambiente elas não estavam vazias, os dados se perderam. É histórico e não se repete.
- **Correção proposta:** registrar como regra de revisão: migration com DELETE exige guarda (`WHERE NOT EXISTS` ou checagem de contagem) e aprovação explícita.
- **Validação:** regra adicionada ao checklist de revisão em TESTING.md.

### DB-005 — Isolamento só por `where` em cada query

- **Módulo:** Multi-tenancy · **Categoria:** Arquitetura · **Severidade:** P3 · **Status:** Aberto · **Esforço:** GG
- **Evidência:** `src/lib/prisma.ts` não tem `$extends` de tenant, e nenhuma migration habilita RLS.
- **Correção proposta:** avaliar uma extensão Prisma que exija `tenantId` em models escopados (falha alto em dev e teste). RLS fica como evolução futura.
- **Validação:** ADR próprio antes de qualquer código.

### OPS-005 — `accessBlockForUser` libera o acesso se a leitura falhar

- **Módulo:** Plataforma/Licenças · **Categoria:** Tratamento de erros · **Severidade:** P3 · **Status:** Aberto · **Esforço:** P
- **Evidência:** `src/lib/platform/access-block.ts:82`.
- **Impacto:** com o banco instável, um escritório bloqueado por pagamento entra. É uma decisão consciente de disponibilidade, mas não está documentada.
- **Correção proposta:** documentar como risco aceito, ou negar o acesso quando a leitura falhar. **Não** usar cache para isso: o bloqueio é regra comercial, e o cache nunca é fonte dela (REDIS.md, princípio 0).
- **Validação:** decisão registrada aqui com data.

### OPS-006 — Agendador sequencial sem alerta de falha

- **Módulo:** Jobs · **Categoria:** Falha operacional · **Severidade:** P3 · **Status:** Aberto · **Esforço:** M
- **Evidência:** `deploy/legispro/docker-compose.yml` (serviço `legispro_cron`): loop em shell com `curl -m 300` sequencial. A falha vira só uma linha de log.
- **Correção proposta:** gravar o último sucesso por job, expor no `/api/platform/capacity` e criar alerta na Gestão SaaS (Fase 9).
- **Validação:** derrubar uma rota de cron em dev faz o painel acusar atraso.

### OPS-007 — Histórico de capacidade só grava quando consultado

- **Módulo:** Capacidade · **Categoria:** Observabilidade · **Severidade:** P3 · **Status:** Aberto · **Esforço:** P
- **Evidência:** `src/lib/runtime/capacity-history.ts` só grava quando `GET /api/platform/capacity` é chamado.
- **Correção proposta:** o agendador chama uma rota interna de amostragem a cada ciclo (Fase 9).
- **Validação:** CapacitySample com uma linha por minuto mesmo sem a LeadForge consultar.

### OPS-008 — Réplica única; estado em memória perdido a cada deploy

- **Módulo:** Infra · **Categoria:** Disponibilidade · **Severidade:** P3 · **Status:** Aberto · **Esforço:** G
- **Evidência:** `container_name: legispro_app` fixo impede réplicas. O Watchtower recria o container a cada `:latest`. Presença e rate limit estão em memória (`runtime/presence.ts`, `rate-limit.ts`).
- **Impacto:** cada deploy derruba as sessões em andamento por alguns segundos e zera o rate limit (janela para brute force).
- **Correção proposta:** a Fase 6 (Valkey) resolve o estado. Zero-downtime e réplicas ficam como evolução futura.
- **Validação:** depois da Fase 6, reiniciar o app mantém presença e contadores de rate limit.

### OPS-009 — Código morto e dependências sem uso

- **Módulo:** Manutenção · **Categoria:** Código morto · **Severidade:** P3 · **Status:** Aberto · **Esforço:** P
- **Evidência:**
  - `src/lib/cache.ts`: nada importa.
  - `p-queue`/`p-retry`: só usados em `runtime/queue.ts` e `runtime/retry.ts`, que só os testes importam.
  - `exceljs` 4.4.0: sem manutenção ativa.
  - `docker-compose.dev.yml` publica o Postgres de dev em todas as interfaces (`5435`).
- **Correção proposta:**
  - Remover `cache.ts`.
  - Manter `p-retry` se a Fase 6 o usar; caso contrário, remover.
  - Avaliar uma alternativa ao `exceljs`.
  - Fazer o bind do dev em `127.0.0.1`.
- **Validação:** `npm run build` e `npm test` verdes depois da remoção.
