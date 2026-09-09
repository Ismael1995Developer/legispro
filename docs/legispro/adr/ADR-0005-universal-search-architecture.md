# ADR-0005 — Universal Search: PostgreSQL como fonte, Fuse.js só como refinamento local

**Status:** Aceito (09/09/2026, CONS-10, formalizando `docs/legispro/productivity/UNIVERSAL_SEARCH_SPEC.md`)

## Contexto

O LegisPro é multi-tenant. Qualquer busca que abranja múltiplas entidades (clientes, processos, leads, documentos, tarefas, agenda) precisa continuar respeitando o mesmo isolamento de tenant/RBAC que toda outra query do sistema já respeita — uma "busca universal" mal desenhada é um vetor natural de vazamento cross-tenant (a categoria de bug mais grave já registrada no histórico do projeto, ver commits `fix(multitenancy)`). Ao mesmo tempo, o briefing desta fase propôs `Fuse.js` como candidato de busca fuzzy — uma biblioteca que opera inteiramente em memória, no client, sobre um array já carregado.

## Decisão

**PostgreSQL é a única fonte de busca multi-tenant.** Toda busca cruzada roda server-side, numa rota que aplica exatamente o mesmo filtro de tenant/RBAC/scope que a rota de listagem de cada entidade já aplica — nunca um caminho separado que "esqueceria" essas regras por engano ou por otimização.

**Fuse.js nunca implementa a busca multi-tenant.** Escopo permitido, explícito: refinar um conjunto de dados **que já foi carregado e já passou pelo filtro de tenant no servidor** — dentro da Command Palette (lista pequena e fixa de navegação/ações), ou dentro de uma tabela já paginada e visível na tela. **Nunca** carregar todos os clientes/processos de um tenant para o browser só para permitir busca fuzzy local — isso inverteria a arquitetura (o client vira a fonte de verdade da busca) e escalaria mal além de um punhado de tenants pequenos.

Camada intermediária: `@tanstack/react-query` para debounce, cancelamento da requisição anterior e cache curto — evita disparar uma query por tecla digitada sem reinventar essa mecânica.

## Consequências

- Nenhuma tela de busca cruzada pode ser implementada "porque é mais rápido no client" sem essa arquitetura — vira item de revisão obrigatório em qualquer PR que toque busca.
- Melhoria futura natural sem mudança de arquitetura: `pg_trgm` (extensão nativa do PostgreSQL, sem dependência npm) para tolerância a erro de digitação — mencionada em `UNIVERSAL_SEARCH_SPEC.md` como evolução, não implementada nesta fase (exigiria migration).
- Detalhe de entidades cobertas, UI de resultado, performance e paginação: ver `docs/legispro/productivity/UNIVERSAL_SEARCH_SPEC.md` (este ADR registra a decisão de arquitetura, não repete a especificação completa).
