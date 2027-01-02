# O que ainda não veio do sistema da Karine

Feature-024 trouxe para o Legispro o **financeiro novo** da Karine (recorrências,
saldo inicial, exceções de repasse, competência, visão geral, lançamentos,
acordos/parceiros com repasse por parcela, rentabilidade e as datas date-only).
Todo o código trazido é escopado por `tenantId` e foi revisado: o `tenantOrLegacy`
da Karine (que tratava registro sem tenant como "do escritório") virou filtro
estrito no Legispro, porque num SaaS multi-tenant isso vazaria dados.

## Fica para a Feature-025 (precisa de `tenantId` nos modelos)

Estes modelos **não têm `tenantId`** no sistema da Karine (instância de um só
escritório). Portar o código como está misturaria dados entre escritórios.

- ~~Fluxos de trabalho (workflow) e casos~~ — **feito na 025.3** (casos por
  escritório; definições globais). Falta só uma tela/rota que use a biblioteca
  (a Karine também ainda não tem) e o procedimento de publicação em produção.
- ~~Fluxos (pipelines) por área e regras~~ — **feito na 025.1** (por escritório).
- ~~Publicações do SIJ, sugestões, execuções e valores do processo~~ — **feito na
  025.4/025.2** (por escritório, token e OAB por escritório).
- Agentes de IA por escritório: estavam cancelados (Feature-027) e o **cadastro** foi
  retomado por decisão do dono em 2026-12-14, com regras próprias
  ([AGENTES-IA.md](AGENTES-IA.md)). Nada foi portado da Karine; não há chave de API.
- WhatsApp: respostas rápidas (`WhatsAppQuickReply`), gateway (`services/wpp-gateway`)
  — **adiado** por decisão do dono.
- Atualizações da Karine em módulos compartilhados que conflitam com o
  isolamento por tenant (Ações, Agenda/Google, Atendimentos, Usuários, Dados,
  Permissões).
- ~~Painel de acompanhamento processual do Dashboard~~ — **feito em 2027-01-02**
  ([DASHBOARD_ACOMPANHAMENTO_PROCESSUAL.md](DASHBOARD_ACOMPANHAMENTO_PROCESSUAL.md)).

## Estado do banco

As migrations da Karine desses módulos **já estão aplicadas** (tabelas criadas e
**vazias/inertes**, sem código que as use). Para não quebrar o isolamento do
Legispro, a migration `20261112130000_stage_pipeline_nullable_tenant_key`:
torna `LegalActionStage.pipelineId` anulável e recria a unicidade `(tenantId, key)`
para etapas sem pipeline. A Feature-025 deve tornar esses modelos tenant-scoped
**antes** de ligar qualquer código.

## SIJ no Legispro (Feature-025.4)

- O token do SIJ é da **plataforma** (`SIJ_API_TOKEN` no ambiente do Legispro;
  `SIJ_BASE_URL` opcional). O escritório não informa token.
- **OAB obrigatória:** sem ao menos uma OAB cadastrada (Usuários: número + UF, ou
  Advogados parceiros) a sincronização não roda; só são gravadas publicações que
  citam a OAB de um advogado do escritório.
- Agendador: `POST /api/cron/sij-publications` (header `x-cron-secret`, 2x/dia)
  percorre os escritórios ativos com módulo de Processos (a OAB de cada um decide o
  que recebe).
- **Validado contra o SIJ real em 2026-11-13** com o token da plataforma: resposta 200 e o leitor do Legispro entende a página (`cases` + `pagination`). Status visível ao Master pela ponte `GET /api/platform/sij/status` (só status; o token segue em variável de ambiente, nunca no banco).

## Auditoria 025.7 (2026-11-13) — atualizações da Karine nos módulos compartilhados

Comparação arquivo a arquivo (ignorando fim de linha) entre
`website-juridico-karine/src/lib` e o Legispro:

| Módulo                | O que a Karine tem a mais                                                                                    | Decisão                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Usuários / Permissões | Usuário "agente de IA" (`User.kind = AI`, `AI_BLOCKED_RESOURCES`) e o recurso `chat`                         | **Não portar**: chaves de IA de cliente canceladas (IA será a Feature-027, modelos da plataforma + saldo de tokens) e chat/WhatsApp adiados. O cadastro de agentes tem regras próprias (AGENTES-IA.md). O resto da diferença é o isolamento por escritório que só o Legispro tem                                                                                                                                                                                  |
| Atendimentos          | Recusa de processo `pre_protocolo` no assistente; lançamentos do assistente com `skipWarnings`               | **Portado** (2026-11-13), com testes                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Ações / Pipelines     | Mesmo comportamento; a diferença é o filtro por escritório do Legispro                                       | Nada a portar                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Dados (importação)    | Ajustes de adaptadores (acordos, clientes, processos) e formato BR                                           | **Feito na 025.8c**: aviso vira "revisar" (acordo com aviso deixava de ser importado — 409), datas em dia civil/São Paulo, relatório com linhas a revisar. O resto da diferença é o isolamento por escritório que só o Legispro tem                                                                                                                                                                                                                               |
| Agenda / Google       | Leitura Google → sistema reorganizada (`google-pull.ts`, sombras, atualização a cada 5 min para o Dashboard) | **Feito na 025.8a/b** por escritório: leitura em módulo próprio com estado por tenant, sombra apagada no Google sai, cache de token por tenant, cancelar/reabrir espelha no Google, Kanban espelha, "hoje" em São Paulo, Dashboard conta a Agenda (cartão "Compromissos hoje"). Responsável por e-mail só entre membros do escritório. **Fica de fora:** o Financeiro novo da Karine que o Dashboard dela usa (baixa parcial, repasse a parceiros) — outro módulo |
