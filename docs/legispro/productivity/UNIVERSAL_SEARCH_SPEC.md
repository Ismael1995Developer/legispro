# Universal Search Spec (proposta) — OSS-PROD-01 / PROD-03

> **Proposta de arquitetura. Nada implementado.** Regra central do briefing, repetida aqui porque é a decisão mais importante deste documento: **Fuse.js NÃO é o mecanismo principal de busca multi-tenant. PostgreSQL é a fonte de busca.** Fuse.js (`fuse.js@7.5.0`, `OSS_PRODUCTIVITY_AUDIT.md` §4) só entra para refinar, no client, um conjunto de resultados **já filtrado por tenant no servidor**.

## 1. Estado atual (o que já existe, o que falta)

Verificado diretamente no código (não assumido): as rotas de listagem do painel (`/api/painel/clientes`, `/api/painel/processos` etc.) já aceitam um parâmetro `q` e já filtram por tenant/RBAC como qualquer outra query do LegisPro — mas **cada módulo busca dentro de si mesmo, sem busca cruzada** (buscar "João Silva" na tela de Clientes não encontra o processo dele nem os documentos associados). Não foi encontrado, em nenhuma rota grepada, uso de `mode: "insensitive"` do Prisma nem de recursos nativos de busca textual do PostgreSQL (`to_tsvector`/`pg_trgm`) — a busca hoje é (na melhor hipótese) um `contains` simples, plausivelmente case-sensitive. Isso significa: **não existe hoje uma "busca universal" para substituir** — é uma capacidade nova, não uma migração de algo que já funciona parcialmente.

## 2. Arquitetura proposta — três camadas

```
┌─────────────────────────────────────────────────────────┐
│ Camada 1 — PostgreSQL (fonte de verdade, sempre)          │
│   Busca server-side, tenant-safe por construção            │
│   (mesmo WHERE tenantId que qualquer query já usa)         │
├─────────────────────────────────────────────────────────┤
│ Camada 2 — TanStack Query (cache/debounce/cancelamento)    │
│   Evita disparar uma query por tecla digitada               │
├─────────────────────────────────────────────────────────┤
│ Camada 3 — Fuse.js (opcional, só sobre resultado já         │
│   carregado — refinar localmente sem nova ida ao servidor)  │
└─────────────────────────────────────────────────────────┘
```

### Camada 1 — PostgreSQL

- Toda busca cruzada (clientes + processos + leads + documentos + tarefas + agenda) parte de uma rota de API nova e dedicada (ex.: `/api/painel/busca?q=...`), que roda uma query por entidade **com o mesmo filtro de tenant/RBAC que a rota de listagem daquela entidade já aplica hoje** — a busca universal não é um atalho que ignora as regras de escopo já existentes, é uma orquestração das mesmas regras em paralelo.
- Melhoria de qualidade de busca recomendada (não obrigatória para um MVP): extensão `pg_trgm` do PostgreSQL (built-in, sem dependência npm) para busca por similaridade tolerante a erro de digitação/acentuação — mais adequado a nomes próprios/processos jurídicos do que `LIKE`/`contains` puro. Decisão de ativar `pg_trgm` é uma migration de banco — fora do escopo desta fase (ver `NÃO FAZER` no briefing: nenhuma migration nesta fase), só registrada aqui como a evolução natural quando a busca universal for implementada de verdade.
- Resultado por entidade limitado (ex.: top 5 por categoria) — a busca universal é para "achar rápido", não para substituir a tela de listagem com filtro completo.

### Camada 2 — TanStack Query

- `useQuery` com `queryKey: ["busca-universal", q]`, debounce de ~300ms antes de disparar (mesmo valor já usado em `FinanceiroList.tsx` para seu próprio debounce local, `setTimeout(load, 300)` — consistência com o que já existe).
- Cancelamento automático da requisição anterior quando o usuário continua digitando (`AbortController` embutido no comportamento padrão do TanStack Query) — evita resultado desatualizado "vencendo a corrida" contra um mais recente.
- Cache curto (poucos segundos) — resultado de busca muda com o dado, não deve ficar em cache longo.

### Camada 3 — Fuse.js (só onde apropriado)

Usos legítimos, explicitamente restritos:

- Dentro da Command Palette (`COMMAND_PALETTE_SPEC.md`), refinar a lista de itens de navegação/ações rápidas (que são um conjunto pequeno, fixo, já carregado inteiro no client — nunca dado de tenant sensível em volume).
- Dentro de uma lista já carregada na tela (ex.: filtrar rapidamente as 40 linhas de uma tabela de Processos já paginada e visível) — filtro instantâneo sem nova ida ao servidor.
- **Nunca** como a implementação de `/api/painel/busca` — essa rota é sempre PostgreSQL.

## 3. Tenant-safety — regra explícita, sem exceção

Toda query de busca universal usa o **mesmo padrão de resolução de tenant que qualquer outra rota do LegisPro já usa** (`resolveTenantContext`/`requireTenant`, conforme o módulo). Não existe um "modo de busca" que pula esse filtro por performance ou conveniência. Um resultado de busca que vazasse entre tenants seria uma falha de segurança grave (dado de um escritório aparecendo para outro) — tratado com a mesma severidade que qualquer bug de isolamento multi-tenant já documentado nos commits `fix(multitenancy)` deste repositório.

## 4. RBAC dentro da busca

Um resultado de busca só aparece se o usuário tiver permissão de **ver** aquele tipo de recurso — a busca universal não é uma porta lateral que mostra processo/cliente para quem não teria acesso pela tela normal. Implementação conceitual: a rota de busca roda a mesma resolução de `scope` (`ALL`/`ASSIGNED`/`DEPARTMENT`/`SELF`, já existente no motor de permissões) por entidade, exatamente como a rota de listagem daquela entidade já faz.

## 5. Entidades cobertas (fase de design — não implementado)

| Entidade      | Campo(s) de busca                            | Observação                                                                                                                                      |
| ------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Clientes      | Nome, CPF/CNPJ, e-mail, telefone             | Alto valor — é o ponto de entrada mais comum de um atendimento.                                                                                 |
| Processos     | Número CNJ, nome do cliente associado, área  | Número de processo é frequentemente digitado parcial/com erro de formatação — candidato natural a `pg_trgm`.                                    |
| Leads (CRM)   | Nome, telefone, origem                       | Mesmo padrão de Clientes.                                                                                                                       |
| Documentos    | Título, tipo, cliente/processo associado     | Não inclui busca de **conteúdo** do documento nesta fase (busca full-text dentro do corpo do documento é uma capacidade maior, fora do escopo). |
| Tarefas/Ações | Título, responsável                          | —                                                                                                                                               |
| Agenda        | Título do evento, cliente/processo associado | —                                                                                                                                               |

## 6. UI de resultado

- Resultado agrupado por entidade (mesmo padrão visual da Command Palette, `COMMAND_PALETTE_SPEC.md` §3) — nunca uma lista plana misturando tipos sem indicação clara do que é o quê.
- Cada resultado mostra o dado mínimo para reconhecimento (nome + um identificador secundário, ex. "João Silva — Cível" para cliente, "0001234-56.2026.8.21.0001 — João Silva" para processo) — nunca só um ID numérico.
- Clique no resultado navega direto para o registro (ou, dentro do workspace de `LEGAL_WORKSPACE_ARCHITECTURE.md`, abre no painel de contexto quando aplicável).

## 7. Performance

- Nunca buscar em texto sem limite/paginação — cada query por entidade tem `LIMIT` explícito.
- Índice de banco (`@@index` no Prisma schema) nos campos de busca mais usados (nome de cliente, número de processo) — decisão de índice específico fica para a fase de implementação real (não uma migration desta fase).
- `pg_trgm` (quando adotado) exige índice GIN/GIST próprio — mesmo raciocínio, decisão de implementação futura.

## 8. O que este documento não decide

- Se/quando implementar `pg_trgm` — melhoria de qualidade, não bloqueante para um MVP de busca universal.
- Rota exata (`/api/painel/busca` é ilustrativo, não uma decisão final de nomenclatura de API).
- Nenhum código é escrito nesta fase.
