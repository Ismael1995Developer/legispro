"use client";

import { useId, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Search, X } from "lucide-react";
import {
  ACTION_LABELS,
  PERMISSION_SCOPES,
  RESOURCE_CATALOG,
  SCOPE_LABELS,
  permissionKey,
  type PermissionAction,
  type PermissionScope,
  type ResourceDefinition,
} from "@/lib/permissions/catalog";
import HelpHint from "@/components/guia/HelpHint";

/** Estado local da matriz: chave `${resource}|${action}` -> escopo concedido.
 * Ausência da chave = não concedido. Um único escopo por recurso (não por
 * ação) — mesma granularidade usada pelos templates em `role-templates.ts`. */
export type GrantMap = Record<string, PermissionScope>;

const DEFAULT_SCOPE: PermissionScope = "DEPARTMENT";

export function matrixKey(resource: string, action: string): string {
  return `${resource}|${action}`;
}

function currentResourceScope(
  grants: GrantMap,
  def: ResourceDefinition,
): PermissionScope {
  for (const action of def.actions) {
    const scope = grants[matrixKey(def.resource, action)];
    if (scope) return scope;
  }
  return DEFAULT_SCOPE;
}

export function withToggledAction(
  grants: GrantMap,
  def: ResourceDefinition,
  action: PermissionAction,
): GrantMap {
  const key = matrixKey(def.resource, action);
  const next = { ...grants };
  if (next[key]) {
    delete next[key];
  } else {
    next[key] = def.scoped ? currentResourceScope(grants, def) : "ALL";
  }
  return next;
}

export function withToggledResource(
  grants: GrantMap,
  def: ResourceDefinition,
): GrantMap {
  return withToggledResources(grants, [def]);
}

/** Mesma lógica de `withToggledResource`, mas para vários recursos de uma vez
 * (checkbox "selecionar todas as permissões" / "selecionar grupo"). Concedido
 * = todo mundo já tinha todas as ações; nesse caso desmarca tudo, senão
 * concede tudo (cada recurso escopado preserva o escopo já escolhido nele). */
export function withToggledResources(
  grants: GrantMap,
  defs: ResourceDefinition[],
): GrantMap {
  const allGranted = defs.every((def) =>
    def.actions.every((a) => grants[matrixKey(def.resource, a)]),
  );
  const next = { ...grants };
  for (const def of defs) {
    const scope = def.scoped ? currentResourceScope(grants, def) : "ALL";
    for (const action of def.actions) {
      const key = matrixKey(def.resource, action);
      if (allGranted) delete next[key];
      else next[key] = scope;
    }
  }
  return next;
}

export function withResourceScope(
  grants: GrantMap,
  def: ResourceDefinition,
  scope: PermissionScope,
): GrantMap {
  const next = { ...grants };
  for (const action of def.actions) {
    const key = matrixKey(def.resource, action);
    if (next[key]) next[key] = scope;
  }
  return next;
}

/** Converte para o contrato de `permissions[]` de Cargos (só os concedidos). */
export function grantMapToRoleGrants(grants: GrantMap): Array<{
  resource: string;
  action: PermissionAction;
  scope: PermissionScope;
}> {
  return Object.entries(grants).map(([key, scope]) => {
    const [resource, action] = key.split("|");
    return { resource, action: action as PermissionAction, scope };
  });
}

/** Converte para o contrato de `permissions[]` de Usuários — matriz completa
 * (Épico 25/27: o repositório substitui todos os overrides pelo estado
 * desejado enviado, então precisa ver TODAS as combinações, não só as
 * marcadas). */
export function grantMapToDesiredUserGrants(grants: GrantMap): Array<{
  resource: string;
  action: PermissionAction;
  granted: boolean;
  scope: PermissionScope;
}> {
  const out: Array<{
    resource: string;
    action: PermissionAction;
    granted: boolean;
    scope: PermissionScope;
  }> = [];
  for (const def of RESOURCE_CATALOG) {
    for (const action of def.actions) {
      const scope = grants[matrixKey(def.resource, action)];
      out.push({
        resource: def.resource,
        action,
        granted: Boolean(scope),
        scope: scope ?? "ALL",
      });
    }
  }
  return out;
}

/** Carrega a matriz a partir do template de um Cargo (`RoleDTO.permissions`). */
export function roleGrantsToMap(
  permissions: Array<{ resource: string; action: string; scope: string }>,
): GrantMap {
  const map: GrantMap = {};
  for (const p of permissions) {
    map[matrixKey(p.resource, p.action)] = p.scope as PermissionScope;
  }
  return map;
}

/** Carrega a matriz a partir das permissões efetivas de um usuário
 * (`UserDetailDTO.permissions`, já resolvidas: template + overrides). */
export function effectivePermissionsToMap(
  permissions: Record<
    string,
    { granted: boolean; scope: string; isOverride: boolean }
  >,
): GrantMap {
  const map: GrantMap = {};
  for (const def of RESOURCE_CATALOG) {
    for (const action of def.actions) {
      const entry = permissions[permissionKey(def.resource, action)];
      if (entry?.granted) {
        map[matrixKey(def.resource, action)] = entry.scope as PermissionScope;
      }
    }
  }
  return map;
}

/** Descrição simples de cada alcance, fiel aos filtros de
 * `lib/permissions/scope-filters.ts` (só texto: não muda o RBAC). */
export const SCOPE_DESCRIPTIONS: Record<PermissionScope, string> = {
  SELF: "Só os registros em que a pessoa é a responsável.",
  ASSIGNED: "Só os registros atribuídos à pessoa.",
  SUBORDINATES:
    "Os registros da pessoa e de quem está abaixo dela na hierarquia (gestor imediato).",
  DEPARTMENT:
    "Os registros de colegas do mesmo departamento. Clientes e processos também entram pelo departamento responsável.",
  ALL: "Todos os registros do escritório.",
};

export interface GrantSummary {
  granted: number;
  total: number;
  groups: Array<{ group: string; granted: number; total: number }>;
}

/** Resumo dos acessos concedidos, por módulo (grupo do catálogo). */
export function summarizeGrants(
  grants: GrantMap,
  catalog: ResourceDefinition[] = RESOURCE_CATALOG,
): GrantSummary {
  const byGroup = new Map<string, { granted: number; total: number }>();
  for (const def of catalog) {
    const entry = byGroup.get(def.group) ?? { granted: 0, total: 0 };
    for (const action of def.actions) {
      entry.total += 1;
      if (grants[matrixKey(def.resource, action)]) entry.granted += 1;
    }
    byGroup.set(def.group, entry);
  }
  const groups = Array.from(byGroup.entries()).map(([group, v]) => ({
    group,
    ...v,
  }));
  return {
    granted: groups.reduce((sum, g) => sum + g.granted, 0),
    total: groups.reduce((sum, g) => sum + g.total, 0),
    groups,
  };
}

function normalize(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Recursos que casam com a busca (nome, módulo ou ação), sem acento. */
export function filterCatalog(
  query: string,
  catalog: ResourceDefinition[] = RESOURCE_CATALOG,
): ResourceDefinition[] {
  const q = normalize(query.trim());
  if (!q) return catalog;
  return catalog.filter((def) =>
    [def.label, def.group, ...def.actions.map((a) => ACTION_LABELS[a])].some(
      (text) => normalize(text).includes(q),
    ),
  );
}

interface PermissionMatrixProps {
  grants: GrantMap;
  onChange: (next: GrantMap) => void;
  disabled?: boolean;
  /** Recursos oferecidos (agente de IA recebe menos). Padrão: todos. */
  catalog?: ResourceDefinition[];
  /** Alcances oferecidos. Padrão: todos. */
  scopes?: readonly PermissionScope[];
}

/**
 * Matriz de permissões (Usuários e Cargos). Etapa 2: busca, módulos
 * recolhíveis, resumo dos acessos e descrição simples dos alcances. Só muda
 * a apresentação: o estado continua sendo o `GrantMap` recebido, e nada é
 * marcado sem um clique explícito.
 */
export default function PermissionMatrix({
  grants,
  onChange,
  disabled = false,
  catalog = RESOURCE_CATALOG,
  scopes = PERMISSION_SCOPES,
}: PermissionMatrixProps) {
  const baseId = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Set<string>>(new Set());

  const visible = useMemo(
    () => filterCatalog(query, catalog),
    [query, catalog],
  );
  const filtering = query.trim().length > 0;

  const groups = useMemo(() => {
    const map = new Map<string, ResourceDefinition[]>();
    for (const def of visible) {
      const list = map.get(def.group) ?? [];
      list.push(def);
      map.set(def.group, list);
    }
    return Array.from(map.entries());
  }, [visible]);

  const allGroups = useMemo(
    () => Array.from(new Set(catalog.map((d) => d.group))),
    [catalog],
  );

  const summary = summarizeGrants(grants, catalog);
  const grantedCountOf = (defs: ResourceDefinition[]) =>
    defs.reduce(
      (sum, def) =>
        sum +
        def.actions.filter((a) => grants[matrixKey(def.resource, a)]).length,
      0,
    );
  const totalActionsOf = (defs: ResourceDefinition[]) =>
    defs.reduce((sum, def) => sum + def.actions.length, 0);

  const allGranted = summary.granted === summary.total;
  const someGranted = summary.granted > 0 && !allGranted;

  const isOpen = (group: string) => filtering || open.has(group);
  const toggleGroup = (group: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });

  return (
    <div className="space-y-3">
      <section
        aria-label="Resumo dos acessos concedidos"
        className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-gray-800" aria-live="polite">
            <strong className="font-semibold">{summary.granted}</strong> de{" "}
            {summary.total} permissões concedidas
          </p>
          <HelpHint guide="permissoes.escopos" placement="end" />
        </div>
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {summary.groups.map((g) => (
            <li
              key={g.group}
              className={`rounded-full px-2 py-0.5 text-xs ring-1 ${
                g.granted === 0
                  ? "bg-white text-gray-600 ring-gray-200"
                  : "bg-primary/5 text-primary ring-primary/20"
              }`}
            >
              {g.group}: {g.granted}/{g.total}
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-56">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500"
          />
          <label htmlFor={`${baseId}-busca`} className="sr-only">
            Buscar permissão
          </label>
          <input
            id={`${baseId}-busca`}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar permissão, módulo ou ação…"
            className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-9 text-sm focus:border-transparent focus:ring-2 focus:ring-primary"
          />
          {filtering && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Limpar busca"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
        {!filtering && (
          <div className="flex gap-1 text-xs">
            <button
              type="button"
              onClick={() => setOpen(new Set(allGroups))}
              className="rounded-md px-2 py-1.5 font-medium text-primary hover:bg-gray-100"
            >
              Expandir todos
            </button>
            <button
              type="button"
              onClick={() => setOpen(new Set())}
              className="rounded-md px-2 py-1.5 font-medium text-primary hover:bg-gray-100"
            >
              Recolher todos
            </button>
          </div>
        )}
      </div>

      {!filtering && (
        <label className="flex items-center gap-2 border-b border-gray-100 pb-3 text-sm font-semibold text-gray-800">
          <input
            type="checkbox"
            checked={allGranted}
            ref={(el) => {
              if (el) el.indeterminate = someGranted;
            }}
            disabled={disabled}
            onChange={() => onChange(withToggledResources(grants, catalog))}
            className="rounded"
          />
          Selecionar todas as permissões
        </label>
      )}

      {groups.length === 0 && (
        <p className="rounded-lg border border-dashed border-gray-200 px-3 py-6 text-center text-sm text-gray-600">
          Nenhuma permissão encontrada para &quot;{query.trim()}&quot;.
        </p>
      )}

      {groups.map(([group, defs]) => {
        const groupGrantedCount = grantedCountOf(defs);
        const groupTotal = totalActionsOf(defs);
        const groupAllGranted = groupGrantedCount === groupTotal;
        const groupSomeGranted = groupGrantedCount > 0 && !groupAllGranted;
        const expanded = isOpen(group);
        const panelId = `${baseId}-grupo-${normalize(group).replace(/\W+/g, "-")}`;
        return (
          <div
            key={group}
            className="overflow-hidden rounded-lg border border-gray-200"
          >
            <div className="flex items-center gap-2 bg-white px-3 py-2">
              <input
                type="checkbox"
                checked={groupAllGranted}
                ref={(el) => {
                  if (el) el.indeterminate = groupSomeGranted;
                }}
                disabled={disabled}
                aria-label={
                  filtering
                    ? `Selecionar as permissões encontradas em ${group}`
                    : `Selecionar todas as permissões de ${group}`
                }
                onChange={() => onChange(withToggledResources(grants, defs))}
                className="rounded"
              />
              <button
                type="button"
                onClick={() => toggleGroup(group)}
                aria-expanded={expanded}
                aria-controls={panelId}
                disabled={filtering}
                className="flex min-h-9 flex-1 items-center justify-between gap-2 rounded-md px-1 text-left text-sm font-semibold text-gray-900 hover:bg-gray-50 disabled:cursor-default disabled:hover:bg-transparent"
              >
                <span className="flex items-center gap-1.5">
                  {expanded ? (
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  )}
                  {group}
                </span>
                <span className="shrink-0 text-xs font-normal text-gray-600">
                  {groupGrantedCount} de {groupTotal}
                </span>
              </button>
            </div>
            {expanded && (
              <div
                id={panelId}
                className="space-y-1.5 border-t border-gray-100 bg-gray-50/40 p-2"
              >
                {defs.map((def) => {
                  const grantedCount = def.actions.filter(
                    (a) => grants[matrixKey(def.resource, a)],
                  ).length;
                  const resourceAllGranted =
                    grantedCount === def.actions.length;
                  const resourceSomeGranted =
                    grantedCount > 0 && !resourceAllGranted;
                  const scope = currentResourceScope(grants, def);
                  const scopeHelpId = `${baseId}-${def.resource}-alcance`;

                  return (
                    <div
                      key={def.resource}
                      className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-gray-100 bg-white px-3 py-2"
                    >
                      <label className="flex w-full shrink-0 items-center gap-2 text-sm font-medium text-gray-800 sm:w-44">
                        <input
                          type="checkbox"
                          checked={resourceAllGranted}
                          ref={(el) => {
                            if (el) el.indeterminate = resourceSomeGranted;
                          }}
                          disabled={disabled}
                          onChange={() =>
                            onChange(withToggledResource(grants, def))
                          }
                          className="rounded"
                        />
                        {def.label}
                      </label>
                      <div className="flex min-w-0 flex-1 basis-48 flex-wrap gap-x-3 gap-y-1">
                        {def.actions.map((action) => (
                          <label
                            key={action}
                            className="flex min-h-7 items-center gap-1.5 text-xs text-gray-700"
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(
                                grants[matrixKey(def.resource, action)],
                              )}
                              disabled={disabled}
                              onChange={() =>
                                onChange(withToggledAction(grants, def, action))
                              }
                              className="rounded"
                            />
                            {ACTION_LABELS[action]}
                          </label>
                        ))}
                      </div>
                      {def.scoped && grantedCount > 0 && (
                        <div className="w-full sm:ml-auto sm:w-auto">
                          <select
                            value={scope}
                            disabled={disabled}
                            onChange={(e) =>
                              onChange(
                                withResourceScope(
                                  grants,
                                  def,
                                  e.target.value as PermissionScope,
                                ),
                              )
                            }
                            className="w-full rounded border border-gray-300 px-2 py-1 text-xs text-gray-800 sm:w-auto"
                            aria-label={`Alcance de ${def.label}`}
                            aria-describedby={scopeHelpId}
                          >
                            {scopes.map((s) => (
                              <option key={s} value={s}>
                                {SCOPE_LABELS[s]}
                              </option>
                            ))}
                          </select>
                          <p
                            id={scopeHelpId}
                            className="mt-0.5 text-[11px] leading-4 text-gray-600 sm:max-w-56"
                          >
                            {SCOPE_DESCRIPTIONS[scope]}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      <details className="rounded-lg border border-gray-200 px-3 py-2 text-xs text-gray-700">
        <summary className="cursor-pointer font-medium text-gray-800">
          O que significa cada alcance?
        </summary>
        <dl className="mt-2 space-y-1">
          {scopes.map((s) => (
            <div key={s} className="flex flex-wrap gap-x-1">
              <dt className="font-semibold">{SCOPE_LABELS[s]}:</dt>
              <dd>{SCOPE_DESCRIPTIONS[s]}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}
