# ADR-0004 — Action Registry: catálogo único de ações

**Status:** Aceito (09/09/2026, CONS-09)

## Contexto

Três specs desta fase (`COMMAND_PALETTE_SPEC.md`, `QUICK_ACTIONS_SPEC.md`, e implicitamente qualquer atalho de teclado futuro) precisam da mesma informação — "quais ações existem, o que cada uma faz, quem pode executá-la" — mas cada spec havia esboçado seu próprio tipo (`PaletteAction`, `QuickAction`) de forma independente. Sem uma decisão explícita de catálogo único, a implementação real correria o risco de nascer como três sistemas de ação paralelos, divergentes por construção (uma ação adicionada a um não apareceria automaticamente nos outros).

## Decisão

**Um único Action Registry**, consumido por Command Palette, Quick Actions e qualquer atalho de teclado — nenhum dos três mantém sua própria lista.

```ts
// Contrato conceitual — não implementado nesta fase
interface RegisteredAction {
  /** Identificador estável, nunca reaproveitado mesmo se a ação for removida (histórico/métricas). */
  id: string;
  /** Texto mostrado na Command Palette e no menu de Quick Actions. */
  label: string;
  /** Termos adicionais de busca (sinônimos, nome antigo, abreviação) — usados pelo filtro local do cmdk/Fuse.js, nunca por busca server-side. */
  keywords: string[];
  /** Onde a ação se aplica: rota específica, contexto de entidade (ex. "dentro de um Cliente"), ou "global". */
  route?: string;
  context?: "global" | { entity: "cliente" | "processo" | ...; };
  /** RBAC — mesmo formato usado por requirePermission()/can() (src/lib/permissions). Ausente = sem checagem própria (ex. navegação pública dentro do painel autenticado). */
  requiredPermission?: { resource: string; action: PermissionAction };
  /** Nunca implícito — toda ação é resolvida dentro do tenant ativo da sessão; este campo existe para o caso raro de uma ação cross-tenant explicitamente autorizada (ex. Platform Master), nunca o padrão. */
  tenantScope: "current-tenant" | "platform-admin";
  /** RBAC por unidade (TenantUnit), quando o recurso da ação for escopado por unidade. */
  unitScope?: "current-unit" | "any-unit-with-permission";
  /** O que a ação faz. "navigate" leva a uma rota; "modal" abre um formulário de criação (Modal/Drawer, LEGISPRO_DESIGN_SYSTEM.md §6.2); "command" executa uma função direta (ex. "Marcar concluído"). */
  type: "navigate" | "modal" | "command";
  handler: () => void; // ou equivalente — assinatura final decidida na implementação
}
```

- **Command Palette** filtra o registro por `context` (ações contextuais primeiro) + `requiredPermission` (nunca mostra o que o usuário não pode fazer) e usa `keywords`/`label` para o matching local (`cmdk`).
- **Quick Actions** (`+Ação`) é a mesma filtragem, restrita a `context` = a entidade da tela atual — literalmente a mesma função de resolução, chamada com um contexto mais estreito.
- **Atalhos de teclado** (`react-hotkeys-hook`) mapeiam uma combinação de tecla a um `id` do registro — nunca definem a ação em si, só o gatilho.

## Consequências

- Uma ação nova adicionada ao registro aparece automaticamente no Ctrl+K, no `+Ação` da tela certa (via `context`), e pode ganhar um atalho depois sem reescrever nada.
- RBAC é checado **num único lugar** (a função de resolução do registro) — elimina o risco de Command Palette e Quick Actions divergirem silenciosamente em quem pode ver o quê.
- `tenantScope`/`unitScope` explícitos por ação tornam auditável, por leitura do registro, se alguma ação foi definida com escopo cross-tenant/cross-unit sem justificativa — normal é `"current-tenant"`/`"current-unit"`; qualquer outro valor deve saltar aos olhos numa revisão.
- **Não decidido aqui**: onde o registro fisicamente mora no código (arquivo único vs. registro distribuído por módulo com um agregador central) — decisão de implementação, não de arquitetura de dados. `COMMAND_PALETTE_SPEC.md` e `QUICK_ACTIONS_SPEC.md` foram atualizados para apontar para este ADR em vez de manter tipos `PaletteAction`/`QuickAction` próprios e divergentes.
