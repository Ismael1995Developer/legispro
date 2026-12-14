# Roadmap — monitoramento jurídico

**Princípio:** só construir sobre o que a API oferece de fato (SIJ-API-MATRIX). O que depende do fornecedor fica bloqueado até a resposta dele (README → "Perguntas para o fornecedor"). Cada bloco tem aprovação própria, teste que falha antes da correção e banco `_test`.

## Bloco A — sem dependência do fornecedor (maior valor, começa já)

**Andamento (30/11/2026): entrega do Bloco A encerrada.**

- **Mesclado na `main`** pelo PR #67 (merge `f25448c`, 30/11/2026), com o gate aprovado. Entraram A1, A2, A7 e o fluxo comercial do SIJ.
- **Publicação e validação operacional: FORGE.** Roteiro e dependências em [RUNBOOK-A1.md → "Publicação do Bloco A"](./RUNBOOK-A1.md#publicação-do-bloco-a-forge). Nenhum deploy foi feito por esta entrega.
- **Próximas entregas:** A3 → A4 → A5 → A6 (tabela abaixo). Cada uma precisa de aprovação própria.
- **A3 implementado (Etapa 3A, 01/12/2026)** na branch `feat/etapa3a-cadastro-cnj`, sem merge e sem deploy. Usa só dados locais (o `PROVIDER-HUB` não foi necessário, porque não há chamada externa). Detalhes e limitações em [DATA-MAPPING.md → "Cadastro pelo CNJ"](./DATA-MAPPING.md#cadastro-pelo-cnj-etapa-3a). A4, A5 e A6 não foram iniciados.
- **A5 implementado (Etapa 3C, 02/12/2026)** na branch `feat/etapa3c-notificacoes`, empilhada sobre a A4 (PR #92), sem merge e sem deploy. Avisos jurídicos na Central de notificações existente, sem canal externo. Detalhes em [DATA-MAPPING.md → "Notificações jurídicas"](./DATA-MAPPING.md#notificações-jurídicas-etapa-3c-a5). A6 não foi iniciado.
- **A4 implementado (Etapa 3B, 01/12/2026)** na branch `feat/etapa3b-descoberta-processos`, empilhada sobre a A3 (PR #91), sem merge e sem deploy. "Processos identificados" usa só as comunicações já recebidas. Detalhes em [DATA-MAPPING.md → "Processos identificados"](./DATA-MAPPING.md#processos-identificados-etapa-3b-a4). A5 e A6 não foram iniciados.
- **A6 dividido em três (Feature-068 da LeadForge, 14/12/2026).** Sem merge e sem deploy:
  - **A6.1, contrato de consumo:** implementado na branch `feat/feature-068-consumo-provedores`. Ver [LEADFORGE-CONTRACT.md](./LEADFORGE-CONTRACT.md#consumo-dos-provedores-a61-feature-068).
  - **A6.2, histórico e custos** e **A6.3, painel:** do lado da LeadForge, não iniciados.

Histórico (27/11/2026):

- **A1 feito**, atrás da flag `SIJ_CENTRAL_SYNC`. Virada e rollback: [RUNBOOK-A1.md](./RUNBOOK-A1.md).
- **A2 feito:** modelo, estados, ativação manual pela plataforma, backfill, APIs, DJEN pela OAB unificada (com espelho para rollback) e tela "OABs monitoradas".
- **A7 feito:** MJ-003 e MJ-004 corrigidos.
- **Provedores:** a matriz está em [PROVIDERS.md](./PROVIDERS.md) e a arquitetura mínima proposta em [PROVIDER-HUB.md](./PROVIDER-HUB.md). O A3 e o A6 seguem essa proposta depois de aprovada.
- **Fluxo comercial do SIJ (prioridade de 27/11/2026) feito:**
  - onboarding com OAB, retroativo e avisos;
  - pedido de ativação com chamado na LeadForge, recuperação e prazo de 24 h;
  - confirmação, suspensão, cancelamento e falha pela ponte v1 idempotente;
  - retroativo gratuito e pago;
  - limites `sijOabs` e `sijRetroMonths` vindos da LeadForge.

  Ver [LEADFORGE-CONTRACT.md](./LEADFORGE-CONTRACT.md).

- **Campos novos do SIJ** (capa, partes, movimentações): aguardam a documentação do fornecedor e um teste controlado ([SIJ-FIELD-VALIDATION.md](./SIJ-FIELD-VALIDATION.md)).

**Próximas entregas (registradas em 30/11/2026, não iniciadas):**

| Ordem | Entrega                         | Depende de                                                                                                       |
| ----- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 1     | A3 — cadastro de processo (CNJ) | Bloco A publicado (usa as comunicações já recebidas); aprovação da proposta do [PROVIDER-HUB](./PROVIDER-HUB.md) |
| 2     | A4 — "novo processo encontrado" | A3 (cadastro assistido) e A1 ligado em produção                                                                  |
| 3     | A5 — notificações sem repetição | A4 (evento novo)                                                                                                 |
| 4     | A6 — consumo na Gestão SaaS     | A1 ligado (dados de `SijIngestRun`); lado LeadForge para exibir os agregados; proposta do PROVIDER-HUB           |

| #   | Entrega                                                                                                                                                                                                                                                                                                                       | Critério de aceitação                                                                                                                                                   |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | **Sincronização única por ciclo (MJ-001):** a plataforma busca a janela **uma vez** e distribui cada comunicação aos escritórios cujas OABs ela cita. Mantém a idempotência, a trava por escritório e o "nunca desfaz triagem"                                                                                                | Teste de integração com 3 escritórios: 1 chamada por página, não 3; cada escritório recebe só o que cita a sua OAB; repetir não duplica. Consumo medido antes e depois  |
| A2  | **OAB monitorada como entidade** (`MonitoredOab`: escritório, usuário opcional, UF, número, status, origem, datas), alimentando o filtro do SIJ **e** a lista do DJEN, com unicidade por escritório. Migration aditiva; os dados atuais (`User.oab*`, `Setting.djen_oabs`, `Lawyer.oab`) são copiados, não movidos            | Uma OAB cadastrada vale nos dois; OAB repetida no escritório é recusada; administrativo sem OAB continua válido; advogado com 2 inscrições funciona                     |
| A3  | **Cadastro de processo pelo CNJ (Etapa 2, com o que existe):** valida o dígito verificador (mod 97); acusa duplicidade no escritório; busca as comunicações **já recebidas** com aquele CNJ; preenche tribunal, órgão e classe da mais recente; marca a origem de cada campo (oficial × manual); o resto fica "não informado" | CNJ inválido recusado; duplicado recusado; campos preenchidos só com valor de comunicação real; nenhum campo inventado; edição manual não é sobrescrita sem confirmação |
| A4  | **"Novo processo encontrado"** a partir de `Lista de distribuição` (já classificada `DISTRIBUICAO`), com cadastro assistido                                                                                                                                                                                                   | Distribuição de OAB do escritório gera 1 sugestão; repetir o sync não gera outra                                                                                        |
| A5  | **Notificações sem duplicidade (Etapa 9):** chave única evento + destinatário + canal; sigiloso nunca leva texto para canal externo; toda notificação aponta para o processo ou a publicação                                                                                                                                  | Mesmo evento entregue 2× gera 1 notificação por canal; e-mail de sigiloso sem conteúdo                                                                                  |
| A6  | **Medição de consumo (Etapa 10, lado LegisPro):** cada execução grava chamadas, páginas, itens recebidos, itens atribuídos e erros (`IntegrationSyncRun`, que já existe); a ponte expõe esses dados à LeadForge, só agregados                                                                                                 | Painel da LeadForge mostra chamadas/dia, por escritório (rateio) e falhas; nada de conteúdo jurídico na ponte                                                           |
| A7  | Correções MJ-003 (comentário) e MJ-004 (remover o fallback `OFFICE_OAB`)                                                                                                                                                                                                                                                      | Teste: escritório sem OAB não consulta OAB nenhuma                                                                                                                      |

## Bloco B — depende da LeadForge (outro repositório) ou de decisão comercial

| #   | Entrega                                                                                                                                | Depende de                                              |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| B1  | Onboarding em 8 passos com estado no LegisPro, idempotente (ONBOARDING.md)                                                             | Definir com a LeadForge quem guarda as perguntas atuais |
| B2  | Limites novos em `entitlements`: `sijOabs` (OABs monitoradas) e, se houver, franquia de consumo; bloqueio transacional como no BUG-002 | Valores e regra comercial na LeadForge                  |
| B3  | Contratação do SIJ no plano básico, ativação só após pagamento confirmado                                                              | Fluxo de pagamento da LeadForge (Mercado Pago)          |
| B4  | Painel de recursos incluídos × usados no LegisPro                                                                                      | B2                                                      |

## Bloco C — depende do fornecedor do SIJ

| #   | Entrega                                                         | Pergunta ao fornecedor               |
| --- | --------------------------------------------------------------- | ------------------------------------ |
| C1  | Cadastro e remoção automáticos de OAB no SIJ                    | API de gestão de OAB (1)             |
| C2  | Capa de processo, partes, movimentações, audiências, documentos | Endpoints de processo (2)            |
| C3  | Webhooks                                                        | Push (3)                             |
| C4  | Um token por escritório (isolamento no fornecedor)              | Sub-contas (5)                       |
| C5  | Processos sigilosos com conteúdo                                | Mecanismo oficial de autorização (6) |

**Sigilosos, enquanto C5 não existir:** a comunicação chega só como "Processo sigiloso" e sem link. O LegisPro mostra que **existe** uma comunicação sigilosa naquele CNJ e direciona ao tribunal. Não há promessa de conteúdo, e a **OAB sozinha nunca libera nada**. O cadastro manual fica protegido por RBAC, isolamento por escritório e auditoria de acesso.

## Custos e consumo

| Item                                            | Hoje                                                                              | Depois do A1                                                                                                |
| ----------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Chamadas ao SIJ por ciclo                       | 1 por página **por escritório** com SIJ ativo (a cada 12 h + botão "Sincronizar") | 1 por página no total. Medido no teste: 3 escritórios = 3 leituras antes, 1 depois. Botão "Sincronizar" = 0 |
| Por dia, com T escritórios e janela de 1 página | ≈ 2 × T (+ cliques manuais)                                                       | ≈ 2 (+ manuais)                                                                                             |
| Preço por chamada, OAB ou comunicação           | **Desconhecido**: não está na documentação                                        | Obter no contrato                                                                                           |
| DJEN                                            | Gratuito, sem limite documentado; cache de 10 min por OAB                         | Igual                                                                                                       |

**Rentabilidade:** sem o preço do fornecedor, só dá para medir **volume** (A6). O custo real entra quando o contrato informar a unidade de cobrança.

## Fora do escopo até nova ordem

Cálculo automático de prazo (não é feito, por regra), consulta por CPF/CNPJ (não existe na API) e consultas de processos de terceiros sem autorização.
