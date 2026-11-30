# SIJ — matriz da API e da integração

**Fontes:**

- OpenAPI oficial "SIJ - API Pública para Clientes", versão 2.0, embutido em `https://sij.rudu.dev/public-docs/swagger-ui-init.js`. Snapshot de 27/11/2026: [`sij-openapi-2.0.snapshot.json`](./sij-openapi-2.0.snapshot.json).
- Validação real feita em 10/11/2026 (14 requisições, só leitura, token de um escritório, nada gravado). Ela estava em `docs/integrations/sij.md`, no repositório de origem (commit `fcaf4f6`, `remotes/karine`), e **não existia** no repositório do LegisPro. Está resumida aqui.
- O código atual do LegisPro (`src/lib/sij/*`, `src/lib/publicacoes/*`).

**Testes desta auditoria:** nenhuma chamada real foi feita em 27/11/2026. Não há token nesta máquina, e o modelo de cobrança do fornecedor é desconhecido. Nada aqui foi presumido: o que não está no OpenAPI nem na validação real está marcado como **não disponível** ou **não documentado**.

## 1. O que a API oferece

A API pública documentada tem **um único endpoint**.

| Item               | Valor                                                                                                                                                                                                                                                                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Endpoint           | `GET https://sij.rudu.dev/api/public/cases`                                                                                                                                                                                                                                                                                                             |
| Funcionalidade     | Lista paginada das **comunicações processuais** (intimações, citações, listas de distribuição) vinculadas ao escritório dono do token                                                                                                                                                                                                                   |
| Autenticação       | Header `X-API-Token` (apiKey). O `?token=` foi aceito só até 01/08/2026                                                                                                                                                                                                                                                                                 |
| Parâmetros         | `page` (≥ 1, padrão 1); `pageSize` (1–1000, padrão 50); `date` (YYYY-MM-DD) **ou** `dateFrom` + `dateTo`; `viewed` (bool); `q` (busca parcial, sem diferenciar maiúsculas, em número do processo com ou sem máscara, texto, classe, órgão, tribunal, tipo de comunicação, tipo de documento, meio, destinatários e advogados); `tribunal` (sigla exata) |
| Padrão sem data    | Só a **data atual**                                                                                                                                                                                                                                                                                                                                     |
| Paginação          | `pagination { page, pageSize, total, hasMore }`; até 1000 itens por página                                                                                                                                                                                                                                                                              |
| Resposta           | `{ officeName, pagination, cases[] }`                                                                                                                                                                                                                                                                                                                   |
| Item de `cases[]`  | **Não documentado** no OpenAPI (cita um tipo `publicCaseItemDTO` que não existe). Os campos abaixo vêm da validação real                                                                                                                                                                                                                                |
| Erros documentados | 400 (parâmetros), 401 (token)                                                                                                                                                                                                                                                                                                                           |
| Limites de uso     | **Não documentados.** Na validação: nenhum header de rate limit e nenhum 429                                                                                                                                                                                                                                                                            |
| Custo / consumo    | **Não documentado.** Depende do contrato com o fornecedor                                                                                                                                                                                                                                                                                               |
| Permissões         | O token é por escritório SIJ. Não há escopos                                                                                                                                                                                                                                                                                                            |

### Campos do item (validação real de 10/11/2026, 100 itens)

| Campo                                               | Observação                                                                     |
| --------------------------------------------------- | ------------------------------------------------------------------------------ |
| `id`                                                | UUID estável; é a chave de idempotência                                        |
| `numeroProcesso`                                    | 20 dígitos, sem máscara                                                        |
| `numeroProcessoComMascara`                          | Não confiável (76% sem máscara)                                                |
| `dataDisponibilizacao`                              | Data do Diário (YYYY-MM-DD); única data do item                                |
| `meio`, `meioCompleto`                              | `"D"` / "Diário de Justiça Eletrônico Nacional"                                |
| `nomeClasse`                                        | Classe processual (caixa inconsistente)                                        |
| `nomeOrgao`                                         | Vara ou órgão julgador                                                         |
| `siglaTribunal`                                     | Ex.: TRT4, TJRS, TRT12                                                         |
| `texto`                                             | Íntegra da comunicação, texto puro                                             |
| `tipoComunicacao`                                   | `Intimação`, `Lista de distribuição`                                           |
| `tipoDocumento`                                     | `Notificação`, `Outros`, `Distribuição`, `Ato ordinatório`, `DESPACHO/DECISÃO` |
| `link`                                              | Link para o PJe/eproc; `null` em processo sigiloso                             |
| `visualizado`                                       | Informativo; o filtro `viewed` **não é confiável**                             |
| `advogados`, `envolvidos`                           | Nome + `inscricoesOab { principal {ufOab, numeroOab}, suplementares[] }`       |
| `advogadosDestinatarios`, `destinatarios`, `partes` | **Sempre vazios** na amostra                                                   |

### Comportamentos confirmados

| ID        | Resultado                                                                            |
| --------- | ------------------------------------------------------------------------------------ |
| SIJ-03    | `date` com `dateFrom`/`dateTo` não dá 400; o `date` prevalece em silêncio            |
| SIJ-04    | `q` com o CNJ encontra o processo, com ou sem máscara, **dentro da janela de datas** |
| SIJ-05/07 | Paginação coerente; mesma consulta devolve os mesmos ids na mesma ordem              |
| SIJ-08    | Filtro `viewed` devolve totais errados                                               |
| SIJ-10    | Volume da amostra: cerca de 100 comunicações em 30 dias, sobre 52 processos          |

## 2. Matriz pedida × API real

| Necessidade                    | Disponível na API?              | Como, ou por que não                                                                                                               | Exige contratação adicional?                              |
| ------------------------------ | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Pesquisa por número CNJ        | **Parcial**                     | `q=<CNJ>` encontra **comunicações** do processo, dentro de um intervalo de datas. Não há consulta de **processo** (cadastro, capa) | —                                                         |
| Pesquisa por OAB + UF          | **Não** (parâmetro inexistente) | O conteúdo é o das OABs cadastradas **na conta SIJ** do token. Não há endpoint para cadastrar ou remover OAB                       | Cadastro de OAB é feito **com o fornecedor**, fora da API |
| Pesquisa por advogado          | **Parcial**                     | `q` busca no nome dos advogados das comunicações                                                                                   | —                                                         |
| Pesquisa por CPF/CNPJ          | **Não**                         | Parâmetro e campos inexistentes                                                                                                    | Perguntar ao fornecedor                                   |
| Consulta de processo (capa)    | **Não**                         | Sem comarca, assuntos, data de distribuição, situação, valor da causa. Só classe, órgão e tribunal da comunicação                  | Perguntar ao fornecedor                                   |
| Monitoramento de processos     | **Não** (por API)               | Não há registrar/remover processo                                                                                                  | Perguntar                                                 |
| Monitoramento de advogados/OAB | **Implícito**                   | A conta SIJ monitora as OABs cadastradas nela; sem API de gestão                                                                   | Contrato com o fornecedor                                 |
| Partes processuais             | **Não** na prática              | `partes`/`destinatarios` existem, mas vieram vazios em 100 de 100                                                                  | —                                                         |
| Representantes                 | **Parcial**                     | Só o advogado do escritório (`advogados`/`envolvidos`)                                                                             | —                                                         |
| Movimentações                  | **Não**                         | A API traz comunicações do Diário, não andamentos                                                                                  | Perguntar                                                 |
| Publicações e intimações       | **Sim**                         | É o núcleo da API                                                                                                                  | —                                                         |
| Audiências                     | **Não** estruturado             | Só no texto da comunicação (o LegisPro já extrai indícios: `hearing-hint.ts`)                                                      | —                                                         |
| Valores processuais            | **Não** estruturado             | Valor em R$ em cerca de 10% dos textos; extração com conferência humana (`publicacoes/values.ts`)                                  | —                                                         |
| Documentos e decisões          | **Não**                         | Só `tipoDocumento` e o `link` para o tribunal                                                                                      | —                                                         |
| Segredo de justiça             | **Só sinalização**              | Item com "Processo sigiloso…" no texto e `link: null`; conteúdo só no tribunal                                                     | Ver ROADMAP, Etapa 3                                      |
| Webhooks / push                | **Não**                         | Nada documentado: só polling                                                                                                       | Perguntar                                                 |
| Sincronização incremental      | **Parcial**                     | Por intervalo de `dataDisponibilizacao`; não há `updatedSince`                                                                     | —                                                         |
| Limites e consumo              | **Não documentados**            | —                                                                                                                                  | Obter no contrato                                         |

## 3. Implementação atual no LegisPro

| Parte                    | Onde                                                                                          | Estado                                                                                                                                                                                                                                                                                               |
| ------------------------ | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cliente HTTP             | `src/lib/sij/client.ts`                                                                       | Header `X-API-Token`, timeout de 15 s, 3 retries com backoff em 429/5xx/rede, erro tipado sem eco do corpo, só intervalo de datas                                                                                                                                                                    |
| Validação                | `src/lib/sij/schema.ts`                                                                       | zod tolerante: só `id`, `numeroProcesso` e `dataDisponibilizacao` são obrigatórios                                                                                                                                                                                                                   |
| Normalização             | `src/lib/sij/normalize.ts`                                                                    | CNJ de 20 dígitos, data só-dia, tribunal em maiúsculas, texto limpo, hash do texto, payload cru guardado, classificação                                                                                                                                                                              |
| Atribuição ao escritório | `src/lib/sij/oab.ts`                                                                          | Só grava se a comunicação citar a OAB (principal ou suplementar) de um advogado **do escritório**; sem OAB identificável, descarta (fail closed)                                                                                                                                                     |
| Sincronização            | `src/lib/publicacoes/sync.ts`                                                                 | Janela incremental (último OK − 3 dias; primeira vez 30 dias; teto de 90), paginação por `hasMore` com teto, idempotente por `(provider, externalId)`, uma execução por escritório (índice parcial RUNNING), vínculo automático por CNJ só com processo único, nunca desfaz triagem humana (BUG-005) |
| Agendamento              | `api/cron/sij-publications` + `legispro_cron`                                                 | A cada 12 h, para escritórios ACTIVE com o módulo `sij`; botão "Sincronizar" no painel                                                                                                                                                                                                               |
| Classificação            | `publicacoes/classify.ts`                                                                     | `SIGILOSO`, `DISTRIBUICAO`, `DESPACHO_DECISAO`, `ATO_ORDINATORIO`, `INTIMACAO`, `OUTRA`                                                                                                                                                                                                              |
| Aproveitamento           | `publicacoes/rules.ts`, `prefill.ts`, `values.ts`, `hearing-hint.ts`, `notify-responsible.ts` | Sugestões de etapa no Kanban (com aprovação), cadastro de processo a partir da publicação (área e UF derivadas do CNJ), valores a conferir, indício de audiência, aviso ao responsável                                                                                                               |
| Tela                     | `CaixaPublicacoes.tsx`, `api/painel/publicacoes/*`                                            | Caixa de publicações com triagem                                                                                                                                                                                                                                                                     |
| Status para a LeadForge  | `api/platform/sij/status`                                                                     | Só status, nunca token nem conteúdo                                                                                                                                                                                                                                                                  |

**DJEN (fonte paralela, gratuita):** `src/lib/djen/client.ts` consulta a API pública Comunica/DJEN do CNJ **por OAB** (`numeroOab`, `ufOab`), com até `djenOabs` OABs por plano, só para exibição (cache de 10 min, nada gravado). Ela tem o que o SIJ não tem: busca direta por OAB.

## 4. Dados ainda não aproveitados

| Dado                                               | Hoje                                  | Proposta                                                                          |
| -------------------------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------- |
| `advogados[].nome` e `inscricoesOab.suplementares` | Usados só para atribuir ao escritório | Mostrar quem foi intimado; detectar OAB suplementar não cadastrada                |
| `tipoComunicacao = "Lista de distribuição"`        | Classificado como `DISTRIBUICAO`      | Base do "novo processo encontrado" (Etapa 2/9), com CNJ, tribunal, órgão e classe |
| `nomeClasse`, `nomeOrgao`, `siglaTribunal`         | Gravados na publicação                | Preencher o processo cadastrado a partir dela (hoje o prefill só usa o CNJ)       |
| `partes`/`destinatarios`                           | Ignorados (vazios)                    | Aproveitar se o fornecedor passar a preencher; o schema já aceita                 |
| `link`                                             | Gravado                               | Botão "abrir no tribunal"                                                         |
| Busca DJEN por OAB                                 | Só exibição                           | Avaliar como fonte de "processos da OAB" sem custo (Etapa 1b)                     |

## 5. Bugs e riscos confirmados na integração

**Situação em 27/11/2026:**

- **MJ-001:** corrigido em dev (A1, flag `SIJ_CENTRAL_SYNC`).
- **MJ-003:** corrigido.
- **MJ-004:** corrigido (A2.2).
- **MJ-002 e MJ-006:** dependem do fornecedor e da LeadForge. O código já separa as contas (`sijAccountKey`) para quando houver token por escritório.

| ID     | Achado                                                                                                                                                                                                                                | Evidência                                                                                            | Severidade                                          |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| MJ-001 | **Consumo multiplicado:** com o token único da plataforma, cada escritório baixa **todas** as comunicações da conta SIJ a cada ciclo e descarta as que não são suas. Com N escritórios, o mesmo conteúdo é baixado N vezes            | `api/cron/sij-publications` percorre os escritórios; `sync.ts` busca a janela inteira por escritório | P1 (custo/escala)                                   |
| MJ-002 | **Todos os escritórios numa conta SIJ só:** o token é de um único "escritório" no SIJ (`officeName`), e todas as OABs de todos os clientes precisam estar cadastradas nele. A segregação é só a filtragem por OAB do lado do LegisPro | `sij/config.ts` (decisão de 12/11/2026)                                                              | P1 (contrato/isolamento a validar com o fornecedor) |
| MJ-003 | Comentário desatualizado em `sync.ts` ("token do escritório, Setting cifrada"); o token é da plataforma                                                                                                                               | `sync.ts:20-23`                                                                                      | P3                                                  |
| MJ-004 | DJEN: escritório sem OAB cai para `OFFICE_OAB` (variável legado single-tenant). **Latente**: nenhum deploy a define, mas se for definida, todo escritório sem OAB veria as intimações dessa OAB                                       | `djen/client.ts` (`parseOab`, `getDjenOabs`)                                                         | P3 (latente)                                        |
| MJ-005 | Contrato real do SIJ ausente do repositório: só existia no projeto de origem                                                                                                                                                          | `docs/integrations/` sem `sij.md`                                                                    | P3 (recuperado aqui)                                |
| MJ-006 | O limite de OABs (`djenOabs`) vale só para o DJEN; não há limite de OABs **monitoradas no SIJ** nem de consumo                                                                                                                        | `modules/entitlements.ts`                                                                            | P2 (regra comercial)                                |
