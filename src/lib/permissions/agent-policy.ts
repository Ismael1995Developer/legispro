/**
 * Política das contas de agente de IA (`User.kind = AI`). Fonte única do que
 * um agente PODE receber; puro, sem banco. Usada na gravação
 * (`users/agents.ts`), na leitura das permissões (`./repository.ts`) e na
 * matriz da tela. Regras em docs/legispro/AGENTES-IA.md.
 *
 * Tudo é negado por padrão. O agente não tem cargo: só vale o que um
 * administrador marcou, e só dentro do teto abaixo.
 */
import {
  RESOURCE_CATALOG,
  type PermissionScope,
  type ResourceDefinition,
} from "./catalog";

export const AGENT_KIND = "AI";

export function isAgentKind(kind: unknown): boolean {
  return kind === AGENT_KIND;
}

/** Filtro Prisma de `User` para "pessoa": seletores de responsável, gestor e
 * destinatário, vagas de usuário e entradas por login. */
export const HUMAN_ONLY = { kind: "HUMAN" } as const;

/**
 * Recursos que nenhum agente recebe, mesmo que passem a ter escopo:
 * administração do escritório e dados em massa; `articles` porque `Post` não
 * tem escritório (o conteúdo é da plataforma).
 */
export const AGENT_BLOCKED_RESOURCES: readonly string[] = [
  "users",
  "roles",
  "departments",
  "settings",
  "audit",
  "data_import_export",
  "articles",
];

/**
 * Alcances aceitos. `ALL` e `SUBORDINATES` ficam de fora: com eles, os
 * departamentos autorizados não limitariam nada.
 */
export const AGENT_SCOPES = [
  "SELF",
  "ASSIGNED",
  "DEPARTMENT",
] as const satisfies readonly PermissionScope[];

/** Recurso sem escopo vale para o escritório inteiro: também não entra. */
export const AGENT_RESOURCE_CATALOG: ResourceDefinition[] =
  RESOURCE_CATALOG.filter(
    (def) =>
      def.scoped === true && !AGENT_BLOCKED_RESOURCES.includes(def.resource),
  );

/** A combinação está dentro do teto do agente? Escopo ausente = não. A ação
 * vale em maiúsculas ou como na chave de permissão (`clients:view`). */
export function isAgentGrantAllowed(
  resource: string,
  action: string,
  scope: string | null | undefined,
): boolean {
  const def = AGENT_RESOURCE_CATALOG.find((d) => d.resource === resource);
  return (
    !!def &&
    (def.actions as readonly string[]).includes(action.toUpperCase()) &&
    !!scope &&
    (AGENT_SCOPES as readonly string[]).includes(scope)
  );
}
