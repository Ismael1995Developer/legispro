# Cobertura dos dados jurídicos: do fornecedor à tela

**Data:** 02/12/2026.
**Pergunta:** por que uma audiência informada pelo monitoramento não aparecia no Dashboard nem na Agenda?
**Fontes:** OpenAPI 2.0 do SIJ (snapshot de 27/11/2026), validação real de 10/11/2026 (já resumida em [SIJ-API-MATRIX.md](./SIJ-API-MATRIX.md)), código da ingestão central, da caixa, do processo, da Agenda e do Dashboard.
**Chamadas ao fornecedor nesta auditoria:** nenhuma. O cron não mudou. Nenhum dado real, payload ou custo está neste documento.

## Diagnóstico

A falha **não** está na API nem na ingestão. O SIJ entrega comunicações do Diário, e a audiência só existe no **texto** delas. A ingestão grava o texto inteiro e o item cru. Ela se perdia em três pontos depois disso:

| #   | Camada       | Falha comprovada                                                                                                                                                                                                                                                           | Correção                                                                                                                                                           |
| --- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Interface    | "Registrar audiência" (caixa) mandava `?novaAudiencia=…&hora=…` para a ficha do processo, mas **nada lia** esses parâmetros: o formulário não abria nem vinha preenchido. O leitor existia no projeto de origem (`d07e8af`) e não foi trazido para o LegisPro.             | A ficha lê o link, abre o formulário preenchido, mostra fonte e trecho e limpa o link (recarregar não reabre).                                                     |
| 2   | Normalização | A data só era procurada quando a categoria era `AUDIENCIA`. A classificação escolhe **uma** categoria por prioridade, e a audiência citada numa comunicação de recurso, acordo, sentença ou numa notificação comum ("será realizada em…") ficava sem sugestão e sem botão. | A indicação de audiência é lida em qualquer comunicação (menos sigilosa). A classificação não mudou: as regras do Kanban continuam iguais.                         |
| 3   | Persistência | Uma audiência só vira registro quando alguém a cadastra no processo, e não havia onde ver as audiências indicadas e ainda não cadastradas. Agenda e Dashboard leem só `Hearing`, então nunca mostravam nada.                                                               | "Audiências a confirmar" no Dashboard, na Agenda e na ficha do processo. Ao confirmar, a audiência guarda a comunicação de origem (`Hearing.sourcePublicationId`). |

Também corrigido: data impossível no texto (31/02) não é mais sugerida ao formulário.

**Já correto, sem mudança:**

- paginação por `hasMore`, com teto e checkpoint só com a janela completa;
- idempotência por `(escritório, provedor, id)`;
- vínculo por CNJ só com processo único no escritório;
- filtro por OAB (fail closed);
- isolamento por escritório;
- escopo da caixa (A5.1B);
- fuso de São Paulo na gravação da audiência.

## Fluxo depois da correção

```
SIJ (comunicação) ─▶ ingestão central ─▶ CourtPublication (texto + item cru)
                                              │
                         vínculo por CNJ ◀────┤ (processo do escritório)
                                              ▼
                     indicação no texto (data, hora, tipo, trecho)
                                              │  status: AGUARDANDO_CONFIRMACAO
                     Dashboard · Agenda · ficha do processo · caixa
                                              │  a pessoa confere e salva
                                              ▼
              Hearing (origin = API, sourcePublicationId) ─▶ Agenda, Dashboard,
                                                           Google Agenda, lembretes
```

Nada é criado sozinho: nem audiência, nem prazo. A triagem da comunicação não muda ao confirmar.

## Matriz por informação

Legenda das colunas:

- **No fornecedor:** o que o SIJ entrega (OpenAPI e validação real).
- **Recebida:** chega ao LegisPro.
- **Armazenada:** vira coluna própria, ou fica só no `payload`.
- **Exibida:** aparece em alguma tela.
- **Descartada:** jogada fora de propósito.
- **Não disponibilizada:** o fornecedor não oferece.

| Informação                      | No fornecedor                                   | Recebida | Armazenada                                            | Exibida                                                                                | Descartada                                                    | Não disponibilizada                 |
| ------------------------------- | ----------------------------------------------- | -------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------- |
| Audiência (data, hora, tipo)    | Só no texto                                     | Sim      | Texto; a audiência confirmada em `Hearing`            | Sugestão a confirmar (Dashboard, Agenda, ficha, caixa); após confirmar, como audiência | —                                                             | Audiência estruturada               |
| Datas da comunicação            | `dataDisponibilizacao`                          | Sim      | `availableAt` (só-dia)                                | Caixa, ficha, sugestões                                                                | —                                                             | Data de publicação, início de prazo |
| Tipo de comunicação / documento | `tipoComunicacao`, `tipoDocumento`              | Sim      | Colunas próprias                                      | Caixa; o tipo na fonte da sugestão                                                     | —                                                             | —                                   |
| Meio                            | `meio`, `meioCompleto`                          | Sim      | Só `payload`                                          | Não (sempre Diário)                                                                    | —                                                             | —                                   |
| Tribunal                        | `siglaTribunal`                                 | Sim      | `tribunal`                                            | Caixa, cadastro por CNJ, sugestões                                                     | —                                                             | —                                   |
| Órgão julgador                  | `nomeOrgao`                                     | Sim      | `orgao`                                               | Caixa, cadastro por CNJ, sugestões                                                     | —                                                             | Comarca, instância                  |
| Classe                          | `nomeClasse`                                    | Sim      | `classe` (caixa normalizada)                          | Caixa, cadastro por CNJ                                                                | —                                                             | —                                   |
| Assunto                         | —                                               | —        | —                                                     | "Não informado"                                                                        | —                                                             | Sim                                 |
| Partes                          | `partes`, `destinatarios` (vazios na amostra)   | Sim      | Só `payload`                                          | Não                                                                                    | —                                                             | Na prática, sim (sempre vazios)     |
| Advogados e OAB                 | `advogados`, `envolvidos`                       | Sim      | `payload`; OAB normalizada na ingestão central        | Não (decidem o escritório dono)                                                        | Item sem OAB do escritório não é entregue a ele (fail closed) | Advogado da parte contrária         |
| Texto (íntegra)                 | `texto`                                         | Sim      | `text` + hash                                         | Caixa; trecho na sugestão de audiência                                                 | —                                                             | —                                   |
| Link do tribunal                | `link` (nulo em sigiloso)                       | Sim      | `link`                                                | Caixa, sugestões                                                                       | —                                                             | —                                   |
| Movimentações                   | —                                               | —        | —                                                     | —                                                                                      | —                                                             | Sim                                 |
| Publicações e intimações        | `/api/public/cases`                             | Sim      | `CourtPublication`                                    | Caixa, ficha, notificações (A5)                                                        | Item inválido fica `INVALID` na central, fora da caixa        | —                                   |
| Valores                         | Só no texto (~10%)                              | Sim      | `ProcessValue` "a conferir"                           | Ficha                                                                                  | —                                                             | Valor estruturado                   |
| Sigilo                          | Só pelo texto ("Processo sigiloso") e link nulo | Sim      | `category = SIGILOSO`                                 | Só a existência                                                                        | Conteúdo não existe no fornecedor                             | Conteúdo sigiloso                   |
| Visualizado no fornecedor       | `visualizado`                                   | Sim      | `remoteViewed`                                        | Não (filtro do SIJ não é confiável)                                                    | —                                                             | —                                   |
| Paginação                       | `page`, `pageSize` ≤ 1000, `hasMore`            | Sim      | `SijIngestRun` (páginas e chamadas)                   | Status da plataforma                                                                   | —                                                             | —                                   |
| Associação por CNJ              | `numeroProcesso` (20 dígitos)                   | Sim      | `processNumber` e `processId` (só com processo único) | Caixa, processos identificados (A4)                                                    | CNJ fora de 20 dígitos fica sem número                        | Consulta de processo por CNJ        |

## RBAC das audiências a confirmar

- **Quem vê:** precisa ver processos **e** ver audiências.
- **Escopo:** a sugestão ainda não tem responsável. Vale o responsável do processo (o mesmo fallback de `getHearingOwner`), recortado pelos dois escopos.
- **Comunicação sem processo:** não gera sugestão. Ela continua na caixa e em "Processos identificados". Depois de cadastrado ou vinculado o processo, a sugestão aparece.
- **Confirmar:** usa a rota de criação de audiência (`hearings:CREATE` e escopo do processo). O servidor confere que a comunicação é do escritório e está vinculada ao mesmo processo.
- **Uma comunicação, uma audiência:** índice único. A segunda confirmação recebe 409.

## Quando a sugestão some

- a comunicação já gerou uma audiência;
- o processo já tem audiência no mesmo dia, cadastrada por qualquer via;
- a comunicação foi tratada ou descartada na caixa;
- a data indicada passou.

Se duas comunicações indicam o mesmo dia no mesmo processo, aparece só a mais recente. Se o processo já tem outra audiência agendada, a sugestão avisa que pode ser redesignação. A audiência antiga **não** é alterada sozinha.

## Limitações (dependem do fornecedor)

- A data vem do texto e exige pista de agendamento ("designada para", "no dia", "às 10h"). Texto sem essa pista não gera sugestão. É a escolha conservadora, para não inventar data.
- O tipo só é sugerido se o texto o escrever (conciliação, instrução, UNA, julgamento). Rito e "inicial" não viram tipo.
- Local, sala e link da audiência não são extraídos.
- Comunicações com mais de 365 dias não são lidas para sugestão. A caixa continua mostrando todas.
- Excluir a audiência confirmada faz a sugestão voltar. Para dispensar, trate ou descarte a comunicação.
- Assunto, partes, movimentações, capa e audiência estruturada continuam sem fonte. Ver [SIJ-FIELD-VALIDATION.md](./SIJ-FIELD-VALIDATION.md): nada é implementado sobre campo que não apareça numa resposta real autorizada. Uma sonda de estrutura exige autorização do dono, com custo e finalidade registrados em [TESTING.md](./TESTING.md).
