# ROADMAP DE PRODUTO — LegisPro

> Fase 1L/22. Backlog executável desta e das próximas execuções. A ordem de fases completa (0-25) já está registrada em `PLANO_MESTRE_LEGISPRO.md` — este documento é o recorte operacional do que vem IMEDIATAMENTE depois desta Fase 1, mais a arquitetura da futura aba "Melhorias" do produto.

## 1. Aba "Melhorias" (arquitetura conceitual, Fase 22 — não implementada agora)

```prisma
model RoadmapItem {
  id          Int      @id @default(autoincrement())
  title       String
  description String
  module      String   // "financial" | "crm" | "documents" | ...
  status      String   // EM_ANALISE | PLANEJADO | EM_DESENVOLVIMENTO | BETA | LANCADO
  planKey     String?  // se associado a um plano específico
  addOnKey    String?  // se for um add-on
  etaQuarter  String?  // "2027-Q1" — opcional, nunca promessa rígida
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}
```

Exibição: lista pública (dentro do painel) filtrável por status/módulo. Voto/feedback (Fase 22, segunda tarefa): arquitetura já comporta uma tabela `RoadmapVote (itemId, tenantId, userId)` no futuro, sem obrigatoriedade de implementar no MVP.

## 2. Backlog imediato — o que vem depois desta Fase 1 (ordem recomendada)

```
[ÉPICO] Fundação de dados
[TAREFA] Adicionar tenantId nullable às tabelas TENANT DIRETO + resolver Client/Attendance sem responsável
[ORIGEM] Fase 1C/1D deste documento
[CRITÉRIOS DE ACEITE]
- migration apresentada e aprovada ANTES de executar (regra desta fase);
- nenhuma tabela TENANT DIRETO fica sem índice em tenantId;
- Client e Attendance ganham responsibleLawyerId na MESMA migration;
- backfill idempotente, validado por contagem;
- zero regressão nos 651 testes atuais.

[ÉPICO] Multi-tenancy
[TAREFA] Implementar resolução de tenantId em requireAuth() + testes anti-IDOR
[ORIGEM] Fase 3 do PLANO_MESTRE_LEGISPRO.md
[CRITÉRIOS DE ACEITE]
- Tenant A nunca acessa recurso de Tenant B (testado por model TENANT DIRETO);
- ADMIN legado deixa de ser bypass global, vira bypass por tenant;
- nenhuma query TENANT DIRETO nova sem filtro de tenant explícito revisado.

[ÉPICO] Entitlements
[TAREFA] Criar Plan/PlanFeature/TenantEntitlement + hasEntitlement/requireEntitlement
[ORIGEM] Fase 3 do PLANO_MESTRE_LEGISPRO.md / RBAC_E_ENTITLEMENTS.md
[CRITÉRIOS DE ACEITE]
- entitlement e RBAC nunca decidem um pelo outro (testado);
- toda feature nova classificada CORE/PLAN/ADD-ON/CONSUMPTION antes de codificar.

[ÉPICO] Billing
[TAREFA] Integrar Mercado Pago (preapproval + webhook idempotente)
[ORIGEM] Fase 4 do PLANO_MESTRE_LEGISPRO.md / BILLING_MERCADO_PAGO.md
[CRITÉRIOS DE ACEITE]
- webhook idempotente por mpEventId;
- nenhum valor de pagamento confiado sem revalidar na API do MP;
- fatura aprovada é o único gatilho que ativa/renova entitlement.

[ÉPICO] Segurança — 2FA
[TAREFA] Implementar TOTP opcional por usuário
[ORIGEM] OPEN_SOURCE_CATALOG.md (speakeasy/otplib + qrcode)
[CRITÉRIOS DE ACEITE]
- fluxo de recuperação caso o usuário perca o segundo fator;
- não quebra login de quem não ativou 2FA;
- auditado (AuditLog em ativação/desativação).

[ÉPICO] Documentos jurídicos
[TAREFA] PDF server-side pesquisável (pdf-lib) + editor de variáveis (TipTap)
[ORIGEM] OPEN_SOURCE_CATALOG.md / docs/AUDITORIA_COMPARATIVA_SAAS_JURIDICO.md seção 25
[CRITÉRIOS DE ACEITE]
- templates existentes continuam gerando conteúdo idêntico;
- PDF gerado tem texto selecionável/pesquisável (não rasterizado).
```

## 3. Regra de não misturar bug com feature nova

Conforme já orientado nesta fase: nenhuma feature nova desta lista deve ser iniciada enquanto BUG-003 (RBAC de escopo em Clientes/Atendimentos) e BUG-020 (migration de `Attendance.estimatedValue`) não tiverem uma decisão explícita — não porque bloqueiam tecnicamente o roadmap, mas porque a resolução deles (campo de responsável em Client/Attendance) É PARTE da mesma migration de `tenantId` (ver `MODELO_DE_DADOS_SAAS.md`, seção 2) — fazer separado seria 2 migrations onde caberia 1.

## 4. O que fica fora desta fase (lembrete)

Captura automática de processos, IA, assinatura eletrônica, portal do cliente, site builder, diligências, calculadora de honorários por OAB, automação de CRM completa — todas dependem da fundação (Tenant + Entitlement) estar pronta e testada primeiro.

## 5. Princípio de produto — gestão inteligente antes de IA/API

O LegisPro não deve competir apenas por quantidade de integrações, APIs ou modelos de IA. O diferencial principal precisa ser a capacidade do próprio software de **reduzir trabalho operacional, organizar o dia jurídico e conectar automaticamente as etapas do escritório**.

O público prioritário é o advogado autônomo e pequenos escritórios. Para esse usuário, um produto que apenas cadastra cliente, processo, tarefa e compromisso em telas separadas não resolve suficientemente o problema. O LegisPro deve funcionar como uma camada operacional inteligente que diminui digitação repetida, evita esquecimentos, mantém vínculos entre módulos e mostra ao advogado o que precisa ser feito agora.

### Regra de prioridade

Antes de acelerar integrações externas de IA ou novas APIs, avaliar se os fluxos nativos entregam:

1. menos cliques;
2. menos cadastro duplicado;
3. menos troca de tela;
4. menos necessidade de lembrar manualmente o próximo passo;
5. contexto completo do cliente/processo no local da tarefa;
6. automações determinísticas para trabalhos repetitivos;
7. indicadores explicáveis e acionáveis;
8. experiência visual simples, rápida, elegante e consistente.

IA deve **potencializar um fluxo já eficiente**, não compensar um fluxo mal desenhado.

## 6. Nova etapa obrigatória — Inteligência Operacional do LegisPro

Esta etapa entra no roadmap **antes da Captura automática de processos por OAB e antes da plataforma de IA completa**.

```text
MT-3
↓
MT-4
↓
Auditoria final multi-tenant
↓
READMEs + documentação
↓
Entitlements / planos / módulos
↓
Mercado Pago
↓
INTELIGÊNCIA OPERACIONAL / UX JURÍDICA
↓
Captura automática de processos por OAB
↓
IA / créditos / OpenAI + Anthropic
↓
Documentos / assinatura / portal / demais módulos
```

### [ÉPICO] Inteligência Operacional — Jornada do advogado

[TAREFA] Mapear a jornada completa do advogado autônomo

[CRITÉRIOS DE ACEITE]

- mapear da entrada do lead até o encerramento financeiro/processual;
- identificar cadastros duplicados, cliques desnecessários e troca excessiva de contexto;
- identificar quais ações o sistema pode executar deterministicamente sem IA;
- definir quais ações exigem confirmação humana;
- gerar backlog de melhorias por ganho de tempo e frequência de uso.

### [ÉPICO] Inteligência Operacional — Focus (era "Meu Dia" — renomeado, decisão de produto CONS-05, ver docs/legispro/adr/ADR-0003-focus-vs-dashboard.md)

[TAREFA] Projetar uma central diária realmente acionável

[CRITÉRIOS DE ACEITE]

- mostrar prazos, audiências, atendimentos, tarefas, follow-ups, cobranças e pendências relevantes;
- priorizar itens por urgência e contexto;
- permitir concluir/adiar/reagendar/abrir contexto com poucos cliques;
- evitar dashboard decorativo: cada card deve levar à ação ou ao detalhamento que explica o indicador.

### [ÉPICO] Inteligência Operacional — Contexto unificado

[TAREFA] Reduzir navegação entre módulos

[CRITÉRIOS DE ACEITE]

- cliente exibe seus processos, atendimentos, contratos, documentos, financeiro, agenda e timeline relacionados;
- processo exibe cliente, ações, prazos, audiências, documentos, financeiro e timeline relacionados;
- evitar redigitação de dados já existentes;
- ações rápidas usam o contexto atual como pré-preenchimento.

### [ÉPICO] Inteligência Operacional — Automação determinística

[TAREFA] Automatizar fluxos repetitivos sem depender de IA

[CRITÉRIOS DE ACEITE]

- processo criado pode gerar automaticamente card/ação operacional conforme regra aprovada;
- alteração de status mantém projeções relacionadas consistentes;
- atendimento concluído pode sugerir/criar contrato, procuração, hipossuficiência, checklist, cobrança e follow-up;
- contrato assinado pode gerar timeline, cobrança e tarefas configuradas;
- nova audiência pode gerar checklist pré-audiência e lembretes;
- toda automação crítica é auditável e oferece confirmação quando houver impacto relevante.

### [ÉPICO] Inteligência Operacional — Ações rápidas

[TAREFA] Criar padrão de Quick Actions por contexto

[CRITÉRIOS DE ACEITE]

- ações frequentes acessíveis sem navegar por múltiplos menus;
- exemplos: criar tarefa, agendar, cobrar consulta, gerar documento, adicionar prazo, registrar movimentação, enviar solicitação ao cliente;
- permissões e tenant continuam obrigatórios;
- atalhos não criam bypass de regra de negócio.

### [ÉPICO] Inteligência Operacional — Timeline como fonte de contexto

[TAREFA] Consolidar eventos relevantes em timeline jurídica

[CRITÉRIOS DE ACEITE]

- lead, atendimento, contrato, documento, processo, ação, prazo, audiência, movimentação, cobrança e pagamento aparecem cronologicamente quando aplicável;
- eventos possuem link para o recurso de origem;
- timeline reduz necessidade de consultar várias telas para reconstruir o histórico;
- preparada para uso futuro por IA sem depender da IA para existir.

### [ÉPICO] Inteligência Operacional — UX e elegância

[TAREFA] Criar padrões de interface orientados à produtividade

[CRITÉRIOS DE ACEITE]

- hierarquia visual consistente;
- formulários progressivos e curtos quando possível;
- valores já conhecidos pré-preenchidos;
- estados vazios orientam o próximo passo;
- loading/error/skeleton padronizados;
- responsividade adequada para uso rápido;
- evitar modais e telas duplicadas para a mesma tarefa;
- principais operações do advogado devem ser avaliadas por quantidade de cliques.

## 7. IA pronta para integração, sem falsa funcionalidade

Durante o desenvolvimento da experiência operacional é permitido preparar pontos de entrada de IA na interface, desde que isso não crie funcionalidade falsa.

Exemplos:

- `Resumir com IA`;
- `Analisar processo`;
- `Sugerir próximas tarefas`;
- `Preparar audiência`;
- `Explicar indicador`;
- `Gerar rascunho`.

Esses pontos devem ser implementados como componentes reutilizáveis e controlados por feature flag/entitlement. Enquanto a plataforma de IA não estiver disponível, devem permanecer ocultos, desabilitados com indicação clara de "em breve", ou ativos somente em ambiente de desenvolvimento.

Não implementar mock que simule resultado de IA para usuário final.

## 8. Critério para decidir entre automação nativa, API e IA

Para cada nova necessidade, usar esta ordem de decisão:

1. **Regra determinística nativa** — se o sistema consegue resolver com dados e regra conhecida, preferir automação normal.
2. **Integração/API externa** — se a informação ou ação depende de fonte externa confiável, integrar API.
3. **IA** — usar quando houver interpretação, sumarização, classificação, geração, extração semiestruturada ou recomendação contextual.
4. **Humano** — manter confirmação obrigatória em decisões jurídicas, financeiras ou destrutivas de maior risco.

Exemplo:

```text
Audiência criada
→ regra nativa cria checklist pré-audiência
→ API sincroniza calendário
→ IA pode resumir o processo e sugerir perguntas
→ advogado revisa/aprova
```

O valor do LegisPro deve vir da combinação dessas camadas, e não da IA isoladamente.

## 9. Métricas de eficácia do produto

Além de métricas técnicas, futuras decisões de UX devem avaliar indicadores operacionais, por exemplo:

- tempo médio para cadastrar um novo cliente;
- tempo entre lead e primeiro atendimento;
- quantidade média de passos para abrir um processo;
- quantidade de cadastros duplicados eliminados;
- percentual de tarefas geradas automaticamente;
- percentual de prazos/audiências com checklist e lembrete configurados;
- tempo para localizar o histórico completo de um caso;
- quantidade de ações executáveis diretamente no Focus;
- uso de automações por tenant;
- redução de tarefas vencidas/sem follow-up.

O objetivo é medir se o LegisPro realmente está economizando tempo do advogado, e não apenas se possui muitas features.
