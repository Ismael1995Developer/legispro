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
- ~~Chaves de API de agentes de IA~~ — **cancelado** (decisão do dono): IA será por
  modelos do master + saldo em tokens (Feature-027).
- WhatsApp: respostas rápidas (`WhatsAppQuickReply`), gateway (`services/wpp-gateway`)
  — **adiado** por decisão do dono.
- Atualizações da Karine em módulos compartilhados que conflitam com o
  isolamento por tenant (Ações, Agenda/Google, Atendimentos, Usuários, Dados,
  Permissões) e o painel de acompanhamento processual do Dashboard.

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
