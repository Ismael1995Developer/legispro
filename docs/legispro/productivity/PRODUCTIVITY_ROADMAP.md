# Productivity Roadmap (proposta) — OSS-PROD-01 / PROD-12

> **Proposta de priorização. Nada implementado, nenhum prazo comprometido.** Consolida as decisões de `OSS_PRODUCTIVITY_AUDIT.md`, `LEGAL_WORKSPACE_ARCHITECTURE.md`, `COMMAND_PALETTE_SPEC.md`, `UNIVERSAL_SEARCH_SPEC.md`, `QUICK_ACTIONS_SPEC.md` e `MY_DAY_PRODUCTIVITY_SPEC.md` numa ordem de execução, e define as métricas de produtividade (PROD-12) que validam se cada onda entregou o que prometeu.

## 1. Fórmula de priorização

```
prioridade = impacto para o advogado ÷ complexidade técnica
```

Escala qualitativa (1-5) usada para cada épico, aplicada com julgamento — não é uma fórmula matemática precisa, é uma régua de comparação relativa entre os candidatos desta fase:

| Épico                                                                                                       | Impacto (1-5)                                                                                                       | Complexidade (1-5)                                                                                           | Razão | Onda                                                 |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----- | ---------------------------------------------------- |
| Meu Dia (PROD-11)                                                                                           | 5 — resolve a pergunta central "o que eu faço agora", tela nova sem equivalente hoje                                | 2 — reaproveita dados/fontes já existentes, sem lib nova, sem schema novo (exceto possível campo de retorno) | 2,5   | **Onda 1**                                           |
| Quick Actions (PROD-10)                                                                                     | 4 — elimina navegação repetida + digitação repetida (contexto pré-preenchido)                                       | 2 — é um padrão de componente sobre o que já existe, sem lib nova                                            | 2,0   | **Onda 1**                                           |
| Command Palette (PROD-02)                                                                                   | 4 — Ctrl+K é o ganho de velocidade mais visível do pacote todo                                                      | 2 — `cmdk`/`react-hotkeys-hook` são libs pequenas, RBAC reaproveita motor existente                          | 2,0   | **Onda 1**                                           |
| Tabela + Modal compartilhados (já especificado em `LEGISPRO_DESIGN_SYSTEM.md`, pré-requisito de quase tudo) | 4 — corrige a dívida que mais gera bug/inconsistência hoje                                                          | 3 — toca 20 e 13 arquivos, precisa de disciplina de migração incremental                                     | 1,3   | **Onda 1** (pré-requisito técnico, não opçional)     |
| Universal Search (PROD-03)                                                                                  | 4 — "menos busca manual" é objetivo explícito do produto                                                            | 3 — nova rota de API, múltiplas entidades, cuidado extra de tenant-safety                                    | 1,3   | **Onda 2**                                           |
| Kanban unificado + regra de autorização server-side (PROD-05)                                               | 3 — consolidação de manutenção, não uma feature nova visível ao usuário final                                       | 3 — unificar dois boards existentes com cuidado de não regredir drag-and-drop                                | 1,0   | **Onda 2**                                           |
| Listas grandes / virtualização (PROD-06)                                                                    | 2 — só relevante para tenants com volume alto, não o público inicial declarado (autônomos/pequenos escritórios)     | 2 — `@tanstack/react-virtual` é direto quando necessário                                                     | 1,0   | **Onda 2** (sob demanda, não por padrão)             |
| Workspace Cliente/Processo com painéis redimensionáveis (PROD-04)                                           | 5 — a mudança estrutural de maior potencial de redução de troca de contexto                                         | 4 — nova camada de layout, responsividade cuidadosa mobile/tablet, precisa de POC antes de comprometer       | 1,25  | **Onda 2** (POC) → **Onda 3** (se aprovado)          |
| Agenda — POC schedule-x (PROD-07)                                                                           | 3 — recorrência de evento é lacuna real hoje; resto é "melhor do que o que já existe" incerto sem comparação direta | 3 — POC analítica, sem substituir nada ainda                                                                 | 1,0   | **Onda 3** (POC isolada, sem compromisso de adoção)  |
| Automações visuais — POC xyflow (PROD-08)                                                                   | 3 — potencial alto a longo prazo, mas motor de automação (fora do frontend) ainda não existe                        | 5 — depende de um motor de automação que é um projeto à parte, bundle pesado (58,5 KB gzip)                  | 0,6   | **Onda 3** (POC de adequação da lib, não da feature) |

## 2. Ondas propostas

### PRODUTIVIDADE ONDA 1 — fundação + ganho imediato

Pré-requisito técnico primeiro (sem ele, as três features de UX não têm onde nascer sem duplicar trabalho depois), seguido pelas três features de maior razão impacto/complexidade:

1. `<DataTable>`/`<Modal>` compartilhados (`LEGISPRO_DESIGN_SYSTEM.md` §6.1/§6.2) — fundação técnica.
2. Meu Dia (`MY_DAY_PRODUCTIVITY_SPEC.md`).
3. Quick Actions (`QUICK_ACTIONS_SPEC.md`).
4. Command Palette (`COMMAND_PALETTE_SPEC.md`) — depende de #1 para o overlay do `<Modal>`/`<Dialog>`, e se beneficia de #2/#3 já existirem (populam a seção "Ações rápidas"/"Ir para" com conteúdo real desde o primeiro dia, em vez de nascer vazia).

**Por que esta ordem**: Quick Actions e Command Palette compartilham a mesma lista de ações (`QUICK_ACTIONS_SPEC.md` §2) — implementar Quick Actions primeiro dá à Command Palette conteúdo pronto para consumir, em vez de duas implementações paralelas que depois precisam ser reconciliadas.

### PRODUTIVIDADE ONDA 2 — busca, consolidação, workspace (POC)

5. Universal Search (`UNIVERSAL_SEARCH_SPEC.md`) — alimenta a Command Palette da Onda 1 com resultado de busca real (a paleta da Onda 1 pode nascer só com navegação/ações, sem busca cruzada ainda — a busca chega aqui).
6. Kanban unificado + auditoria de autorização server-side (`LEGAL_WORKSPACE_ARCHITECTURE.md` §7) — consolidação de dívida técnica, não uma feature nova visível.
7. Virtualização de listas (`LEGAL_WORKSPACE_ARCHITECTURE.md` §8) — só nos pontos que já demonstrarem necessidade real (auditoria de tenant grande, se/quando existir).
8. POC de `react-resizable-panels` para o Workspace Cliente/Processo (`LEGAL_WORKSPACE_ARCHITECTURE.md`) — POC isolada, decisão de seguir para implementação real fica para depois de validar em dispositivo real (mobile/tablet) e acessibilidade de teclado no divisor.

### PRODUTIVIDADE ONDA 3 — expansão e POCs de maior investimento

9. Se a POC da Onda 2 aprovar o Workspace de painéis: implementação real do layout duplo Cliente/Processo.
10. POC analítica de `schedule-x` (`OSS_PRODUCTIVITY_AUDIT.md` §7) — comparação formal contra `AgendaView.tsx` atual, usando só os pacotes gratuitos, recorrência de evento como o ganho mais concreto a validar.
11. POC de adequação de `@xyflow/react` como camada visual de automação (`OSS_PRODUCTIVITY_AUDIT.md` §8) — só a avaliação técnica da lib (ela é adequada como camada visual?), **não** a implementação do motor de automação nem da feature de automação em si.

## 2.1 O que fica deliberadamente fora de qualquer onda nesta fase

- Motor de automação (execução real de regras tipo "movimentação → tarefa → notificação") — o briefing pede só avaliar se React Flow serve como camada visual, não construir o motor.
- Qualquer recurso pago (Schedule-X Premium, Tiptap Pro/Collaboration/Cloud) — ficam `REVIEW_REQUIRED`, decisão comercial explícita fora do escopo de qualquer onda técnica.
- IA (sugestão, priorização automática, resumo) — nenhuma onda desta fase inclui isso; `MY_DAY_PRODUCTIVITY_SPEC.md` §4 é explícito que a heurística de "cliente precisa de atenção" é regra determinística, não IA.

## 3. Métricas de produtividade (PROD-12)

Definidas agora para que a fase de implementação já nasça instrumentada — sem métrica, nenhuma onda pode ser validada como "deu certo" ou não, só sentida subjetivamente.

| Métrica                                        | Como medir (conceitual)                                                                                                                                     | O que valida                       |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Tempo para encontrar cliente                   | Timestamp entre abrir a busca/paleta e clicar um resultado de cliente                                                                                       | Universal Search + Command Palette |
| Tempo para encontrar processo                  | Idem, para processo                                                                                                                                         | Universal Search + Command Palette |
| Cliques para criar tarefa                      | Contagem de interações entre "intenção de criar" e "tarefa salva"                                                                                           | Quick Actions                      |
| Cliques para criar processo                    | Idem                                                                                                                                                        | Quick Actions                      |
| Tempo para reconstruir contexto de um processo | Timestamp entre abrir o Processo/Cliente e a última interação relevante (aproximação — não é uma medida perfeita, mas comparável antes/depois do Workspace) | Workspace de painéis (PROD-04)     |
| Ações feitas via Ctrl+K                        | Contagem de execuções de ação a partir da Command Palette vs. via navegação normal                                                                          | Command Palette                    |
| Uso de atalhos de teclado                      | Contagem de invocações de `useHotkeys` registrados                                                                                                          | Command Palette / atalhos futuros  |
| Ações feitas via Meu Dia                       | Contagem de CTA clicado a partir da tela Meu Dia                                                                                                            | Meu Dia                            |
| Uso de Quick Actions                           | Contagem de `+Ação` aberto e ação selecionada, por tipo                                                                                                     | Quick Actions                      |
| Tempo poupado por automação                    | Só mensurável depois que uma automação real existir (PROD-08) — reservado, não aplicável nesta fase                                                         | Automações (Onda 3+, condicional)  |
| Redução de navegação entre telas               | Contagem de troca de rota por sessão, comparada antes/depois de cada onda                                                                                   | Todas as ondas, métrica agregada   |

**Nota de implementação (não decidida nesta fase)**: essas métricas exigem uma camada de instrumentação de evento (ex.: um `trackEvent(name, props)` simples, server-side ou client-side com envio assíncrono) — se o LegisPro ainda não tem uma, definir essa camada é um pré-requisito técnico da Onda 1, análogo ao `<DataTable>`/`<Modal>` — mas como o briefing não pediu para avaliar biblioteca de analytics nesta fase, fica registrado como dependência a resolver na fase de implementação, não uma biblioteca auditada aqui.

## 4. Riscos transversais a monitorar em toda onda

- **Regressão de RBAC/tenant**: toda feature desta fase (Command Palette, Quick Actions, Universal Search, Kanban) tem uma superfície de "mostrar algo que o usuário não deveria ver" — cada uma tem uma seção dedicada de RBAC/tenant no respectivo spec; nenhuma implementação deve pular essa revisão.
- **Peso de bundle**: `@xyflow/react` (58,5 KB gzip) e, em menor grau, `cmdk` (14,6 KB) precisam de lazy-loading nas telas/fluxos que os usam — nunca no bundle principal do painel inteiro.
- **Dependência comercial confundida com OSS**: qualquer decisão futura de usar Schedule-X Premium ou Tiptap Pro/Collaboration precisa passar por aprovação comercial explícita — nunca instalada "porque parecia só mais uma versão".
