# Mapeamento SIJ → banco

**Origem:** item de `GET /api/public/cases` (campos da validação real, ver SIJ-API-MATRIX).
**Destino:** `CourtPublication` (`prisma/schema.prisma`), via `src/lib/sij/normalize.ts`.

| Campo SIJ                       | Coluna                              | Transformação                                | Uso                                                                                     |
| ------------------------------- | ----------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------- |
| `id`                            | `externalId` (+ `provider = "SIJ"`) | —                                            | Idempotência: único por escritório, provedor e id                                       |
| `numeroProcesso`                | `processNumber`                     | Só dígitos; aceito só com 20 dígitos         | Vínculo automático com o `Process` do escritório (só se houver exatamente um)           |
| `numeroProcessoComMascara`      | — (fica no `payload`)               | Ignorado (não confiável); a máscara é gerada | —                                                                                       |
| `dataDisponibilizacao`          | `availableAt`                       | Data só-dia (`toDateOnlyInstant`)            | Ordenação e janela; **não** é data de publicação nem início de prazo                    |
| `siglaTribunal`                 | `tribunal`                          | Maiúsculas                                   | Filtros e exibição                                                                      |
| `nomeOrgao`                     | `orgao`                             | —                                            | Exibição                                                                                |
| `nomeClasse`                    | `classe`                            | Caixa normalizada                            | Exibição e regras                                                                       |
| `tipoComunicacao`               | `tipoComunicacao`                   | —                                            | Classificação                                                                           |
| `tipoDocumento`                 | `tipoDocumento`                     | —                                            | Classificação                                                                           |
| `texto`                         | `text`, `textHash`                  | Texto limpo + SHA-256                        | Leitura, regras, valores, audiência; o hash detecta mudança                             |
| `link`                          | `link`                              | —                                            | Abrir no tribunal (nulo em sigiloso)                                                    |
| `visualizado`                   | `remoteViewed`                      | —                                            | Informativo; a triagem tem status próprio                                               |
| `advogados`, `envolvidos` (OAB) | —                                   | `oabsOfSijItem`                              | Decide **a qual escritório** a comunicação pertence (fail closed)                       |
| item inteiro                    | `payload` (JSON)                    | —                                            | Auditoria e reprocessamento                                                             |
| —                               | `category`                          | `classifyPublication`                        | `SIGILOSO`, `DISTRIBUICAO`, `DESPACHO_DECISAO`, `ATO_ORDINATORIO`, `INTIMACAO`, `OUTRA` |

## Dado oficial × dado manual

- A publicação inteira é dado **oficial importado**. A triagem (status, processo vinculado manualmente) é do usuário, e o sync **nunca** a sobrescreve (BUG-005).
- O `Process` cadastrado a partir da publicação recebe só sugestões (área e UF derivadas do CNJ), conferidas pela pessoa antes de gravar.
- **Origem por campo (Etapa 3A):** o `Process` guarda em `fieldSources` de onde veio cada campo preenchido pelo cadastro pelo CNJ. Ver "Cadastro pelo CNJ" abaixo.

## Campos que a Etapa 2 pede e a API **não** fornece

Instância, comarca (só há o órgão), assuntos, data de distribuição, situação processual, valor da causa (só no texto, cerca de 10%), partes (vazias), advogados da parte contrária, movimentações, audiências estruturadas, documentos e indicador estruturado de sigilo (só pelo texto). Esses campos **ficam como "não informado"** até haver uma fonte oficial.

## Cadastro pelo CNJ (Etapa 3A)

**Onde:** formulário de novo processo (`ProcessoForm`), rota `GET /api/painel/processos/consulta-cnj` e `src/lib/processos/cnj-lookup.ts`.

**Fontes, nesta ordem, todas locais e do próprio escritório:**

1. o próprio número (dígito verificador módulo 97, tribunal e UF pelos códigos J e TR);
2. o `Process` do escritório (duplicidade);
3. as `CourtPublication` do escritório, ou seja, as comunicações já entregues pelo Monitoramento jurídico.

A caixa central da plataforma (`SijInboxItem`) não é lida. Nenhum fornecedor é chamado, nenhuma sincronização ou retroativo é disparado e o cron não muda.

| Campo do formulário   | Coluna                    | Origem                                                                         | Preenchimento                       |
| --------------------- | ------------------------- | ------------------------------------------------------------------------------ | ----------------------------------- |
| Tribunal              | `Process.tribunal` (nova) | `CourtPublication.tribunal` mais recente; senão o número (TJ, TRT, TRF)        | Automático se o campo estiver vazio |
| Vara / órgão julgador | `Process.court`           | `CourtPublication.orgao` mais recente                                          | Automático se o campo estiver vazio |
| Classe processual     | `Process.classe` (nova)   | `CourtPublication.classe` mais recente                                         | Automático se o campo estiver vazio |
| Estado (UF)           | `Process.state`           | Número (TJ e TRT)                                                              | Automático se o campo estiver vazio |
| Área                  | `Process.area`            | Número (J=5 → trabalhista)                                                     | Só com "Usar este valor"            |
| Valor da causa        | `Process.claimValue`      | "Valor da causa" no texto (`extractProcessValues`), com o trecho para conferir | Só com "Usar este valor"            |

**Regras:**

- **Campo digitado não é sobrescrito.** Se já houver valor, a consulta mostra a sugestão ao lado e só troca com "Usar este valor".
- **Origem conferida no servidor.** O formulário informa só quais campos manteve (`lookupFields`). O servidor refaz a consulta e grava a origem (`fieldSources`: origem, comunicação, data de disponibilização, data do registro) apenas se o valor enviado for igual ao da fonte. Editar o campo depois remove a origem: o valor vira manual.
- **Duplicidade.** O mesmo CNJ só uma vez por escritório, no cadastro, na edição e no protocolo do pré-processo. Uma trava por escritório e número segura cadastros simultâneos. Se o processo existente estiver fora do escopo de quem consulta, o aviso vem sem o link.
- **Dígito verificador.** Vale para número novo ou alterado. Processo antigo que não muda o número não é bloqueado.
- **Sigiloso.** A comunicação sigilosa aparece só como existente (data e categoria). Não fornece valor nem texto, e o tipo e o órgão não são mostrados.
- **Comunicações.** A consulta lista as mais recentes. Ao cadastrar, a pessoa pode vincular ao processo as que ainda estão "Novas" e sem processo, pelo mesmo vínculo da caixa, o que exige permissão de editar processos. Triagem já feita não muda. **Nenhum prazo é criado**, e o valor extraído entra como "a conferir".
- **Permissão.** A consulta exige permissão para cadastrar processos no escritório e respeita o módulo de Processos.

**Limitações (fonte não existe hoje):**

- Assunto, instância, partes, data de distribuição e movimentações estruturadas ficam "não informado".
- O DJEN não é consultado por CNJ: ele não é gravado localmente, e consultá-lo seria uma chamada externa nova (fora do escopo).
- Processo sem nenhuma comunicação recebida só recebe o que o número informa. O cadastro manual continua igual.
- A consulta lê os dados já gravados mesmo que o Monitoramento jurídico tenha saído do plano. É a mesma regra da caixa de publicações: o dado já é do escritório.

## Processos identificados (Etapa 3B, A4)

**Onde:** `src/lib/processos/discovery.ts`, tabela `ProcessDiscovery`, rotas `/api/painel/processos-identificados` e a seção "Processos identificados" em Atualizações processuais.

**Fonte:** só as `CourtPublication` do próprio escritório, as mesmas da caixa. Não há chamada a fornecedor, sincronização extra nem retroativo, e o cron não muda.

| Coluna               | Origem                                                                                              |
| -------------------- | --------------------------------------------------------------------------------------------------- |
| `processNumber`      | `CourtPublication.processNumber`, só com o dígito verificador correto                               |
| `communications`     | Comunicações do escritório com o CNJ, inclusive as sigilosas                                        |
| `tribunal`           | Da comunicação mais recente que informa, sem contar as sigilosas. A tela usa o número quando faltar |
| `classe`             | Da comunicação mais recente que informa, sem contar as sigilosas                                    |
| `hasSigilosa`        | Existe comunicação sigilosa: só o aviso, sem conteúdo                                               |
| `lastAvailableAt`    | Disponibilização da comunicação mais recente                                                        |
| `firstSeenAt`        | Primeira identificação                                                                              |
| `lastSeenAt`         | Última vez que os dados mudaram (repetir sem mudança não altera)                                    |
| `source`, `provider` | `MONITORAMENTO` e o fornecedor técnico, que a tela não mostra                                       |

**Quando roda:**

1. Ao fim de cada lote gravado no escritório (`processPage`), só para os CNJs daquele lote. Uma falha aqui não derruba a gravação.
2. Ao abrir a lista, que anda até 200 CNJs ainda sem sugestão. Cada abertura continua de onde a anterior parou. No modo suporte, que é somente leitura, só lista.

**Regras:**

- **Quando nasce uma sugestão:** o CNJ é válido, não há processo com ele no escritório e existe ao menos uma comunicação sem processo.
- **Sem duplicidade:** uma linha por escritório e CNJ, com chave única e `INSERT … ON CONFLICT`. Execuções simultâneas não duplicam.
- **Status (PENDENTE, CADASTRADO, IGNORADO):** a descoberta nunca muda o status.
  - **Ignorada:** continua ignorada e não volta para a lista de pendentes; só "Restaurar" a devolve.
  - **CADASTRADO:** quando o CNJ ganha processo no escritório (pelo formulário da A3 ou por outro caminho). Volta a PENDENTE se o processo for excluído.
- **Revisar e cadastrar:** abre o formulário da A3 com o CNJ. Nada é cadastrado sem confirmação.
- **Vincular a processo existente:** o processo precisa ser do escritório e do escopo de quem age. As comunicações abertas são ligadas pelo vínculo da caixa, o número do processo não muda e nenhum prazo é criado.
- **Permissões:** listar exige `processes:VIEW`; ignorar, restaurar e vincular exigem `processes:EDIT`, com auditoria.

**Limitações:** comunicação sem CNJ válido não gera sugestão. Comunicação já vinculada a um processo de número diferente também não. A sugestão criada numa ingestão ao vivo avisa pela A5 (abaixo).

## Notificações jurídicas (Etapa 3C, A5)

Tabelas novas: `LegalNotification` (um aviso por pessoa) e `LegalNotificationPreference` (categoria desligada por pessoa). Ficam no LegisPro; nada vai para a LeadForge.

| Evento                 | Quando                                                                           | Quem recebe                                              | Origem (chave)                                |
| ---------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------- | --------------------------------------------- |
| Processo identificado  | A A4 cria a sugestão numa ingestão ao vivo; última comunicação com até 7 dias    | Administrador e quem tem `processes:VIEW` com escopo ALL | `discovery:<id>`                              |
| Publicação judicial    | Comunicação nova de processo cadastrado, com até 7 dias                          | Advogado responsável, ativo e com `processes:VIEW`       | `publication:<id>`                            |
| Monitoramento ativado  | A plataforma ativa uma OAB do escritório                                         | Administradores                                          | `oab-activated:<oab>:<data da ativação>`      |
| Falha no monitoramento | Ativação recusada pelo fornecedor, ou busca retroativa que esgotou as tentativas | Administradores                                          | `activation-failed:<id>`, `retro-failed:<id>` |

- **Sem duplicidade:** a chave única é (escritório, pessoa, tipo, origem). Reprocessar ou rodar em paralelo não cria outro aviso. Duas comunicações com o mesmo texto são duas origens.
- **Não avisam:**
  - o retroativo;
  - a redistribuição de itens antigos;
  - a varredura feita ao abrir "Processos identificados";
  - a sugestão ignorada que recebe comunicação nova;
  - restaurar uma sugestão.
- **Texto:** só número do processo, tribunal (se não for sigilosa) e data. Nunca o inteiro teor, o órgão ou a classe de comunicação sigilosa. Nada é marcado como importante e nenhum prazo é criado.
- **Leitura:** a cada consulta, o acesso é conferido de novo:
  - permissão e escopo do processo;
  - módulo Processos no plano;
  - origem ainda existente no escritório;
  - para Monitoramento, ser administrador.
    Sem acesso, o aviso some da lista e da contagem.
- **Preferências:** Processos, Publicações judiciais e Monitoramento jurídico podem ser desligadas por pessoa; desligar impede os próximos avisos. Sistema e Financeiro seguem as regras da LeadForge.
- **Feature-058.8:** o aviso de publicação ao responsável saiu do lembrete e foi para a Central. Os lembretes já criados ficam.

**Limitações:** sem fonte de movimentações, não há aviso de movimentação. Não há resumo diário nem agrupamento, porque não existe estrutura para isso. Não há envio por e-mail, WhatsApp ou SMS.

## Audiências a confirmar

**Onde:** `src/lib/publicacoes/hearing-hint.ts` (extração), `hearing-candidates.ts` (lista), rota `GET /api/painel/publicacoes/audiencias`, Dashboard, Agenda e ficha do processo. Diagnóstico e matriz completa em [COBERTURA-DADOS.md](./COBERTURA-DADOS.md).

| Dado da sugestão   | Origem                                                                       |
| ------------------ | ---------------------------------------------------------------------------- |
| Data e hora        | Texto da `CourtPublication`, só com pista de agendamento                     |
| Tipo               | Texto, só se escrito (conciliação, instrução, UNA, julgamento)               |
| Trecho (evidência) | Texto original em volta da indicação                                         |
| Fonte              | `availableAt`, `tribunal`, `orgao`, `tipoComunicacao`, `link` da comunicação |
| Status             | Sempre `AGUARDANDO_CONFIRMACAO` (não é gravado: é calculado na leitura)      |

Ao confirmar, a pessoa grava um `Hearing` com `origin = "API"` e `sourcePublicationId` (único; FK `SET NULL`). Edição não troca a origem. Nenhum prazo é criado.

## Ingestão central e OAB monitorada (Bloco A1/A2)

| Tabela                | Dono                             | Conteúdo                                                                                                                                                                                                        | Quem lê                                                             |
| --------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `SijInboxItem`        | Plataforma (sem `tenantId`)      | Item cru do SIJ (`payload`), `externalId`, CNJ, `oabKeys` normalizadas, `textHash`, status (PENDING, DELIVERED, UNASSIGNED, CONFLICT, INVALID, FAILED) e motivo                                                 | Só a ingestão. Retenção de 120 dias                                 |
| `SijIngestRun`        | Plataforma                       | Uma linha por execução e conta: janela, `apiCalls`, páginas, contagem de itens por resultado (recebidos, novos, alterados, inválidos, entregues, sem dono, em conflito, pendentes), escritórios, duração e erro | Ingestão; base da medição de consumo (A6)                           |
| `SijIngestCheckpoint` | Plataforma                       | Fim da última janela lida por inteiro, por conta                                                                                                                                                                | Ingestão                                                            |
| `MonitoredOab`        | Escritório (`tenantId`, cascata) | UF e número normalizados, titular opcional (`userId`), origem, `djenEnabled`, `sijStatus`, conta SIJ, datas e autor da ativação, aprovação de compartilhamento                                                  | Escritório (a própria lista); plataforma (fila sem nomes); ingestão |

O destino continua sendo `CourtPublication` por escritório, gravado pelo mesmo `processPage`: o mapeamento campo a campo acima não muda. Cada escritório que recebe ganha um resumo em `IntegrationSyncRun`.
