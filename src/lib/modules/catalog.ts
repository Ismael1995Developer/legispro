/**
 * Módulos comerciais do Legispro — espelham os módulos do catálogo
 * `erp_juridico` do LeadForge (`essencial`, `processos`, `documentos`,
 * `honorarios`). Fonte única de "qual recurso de permissão pertence a qual
 * módulo". Permissão (RBAC) e módulo (plano) são independentes: o usuário
 * precisa dos dois.
 */

export const MODULE_KEYS = [
  "essencial",
  "processos",
  "documentos",
  "honorarios",
  // Feature-043: integração com o SIJ (caixa de publicações dos tribunais).
  // Incluída no Plus e no Premium; no Basic, extra contratado à parte.
  "sij",
] as const;

export type ModuleKey = (typeof MODULE_KEYS)[number];

export const MODULE_LABELS: Record<ModuleKey, string> = {
  essencial: "Essencial",
  processos: "Processos",
  documentos: "Documentos",
  honorarios: "Honorários e financeiro",
  // Nome visível ao cliente; a chave técnica continua `sij` (Etapa 2).
  sij: "Monitoramento jurídico",
};

/**
 * Recurso sem permissão RBAC própria, só de plano: a integração com o SIJ
 * (configuração, sincronização e cron). Quem pode mexer continua decidido
 * pelo `requireAdmin` de cada rota.
 */
export const SIJ_RESOURCE = "sij";

/** Recurso do catálogo RBAC (`permissions/catalog.ts`) → módulo. */
export const RESOURCE_MODULE: Record<string, ModuleKey> = {
  // Essencial: base do escritório, comercial e administração
  dashboard: "essencial",
  clients: "essencial",
  attendances: "essencial",
  appointments: "essencial",
  agenda: "essencial",
  reminders: "essencial",
  crm: "essencial",
  articles: "essencial",
  users: "essencial",
  roles: "essencial",
  departments: "essencial",
  settings: "essencial",
  audit: "essencial",
  data_import_export: "essencial",
  // Processos: o que gira em torno do processo judicial
  processes: "processos",
  actions: "processos",
  deadlines: "processos",
  hearings: "processos",
  agreements: "processos",
  contracts: "processos",
  partners: "processos",
  // Documentos
  documents: "documentos",
  // Honorários e financeiro
  finance: "honorarios",
  profitability: "honorarios",
  marketing: "honorarios",
  // Integração com o SIJ (recurso só de plano, ver SIJ_RESOURCE)
  [SIJ_RESOURCE]: "sij",
};

export function isModuleKey(value: unknown): value is ModuleKey {
  return (
    typeof value === "string" &&
    (MODULE_KEYS as readonly string[]).includes(value)
  );
}

/** Módulo do recurso; `undefined` = recurso fora do catálogo (não é
 * limitado por plano — ex.: recursos novos ainda não classificados). */
export function moduleForResource(resource: string): ModuleKey | undefined {
  return RESOURCE_MODULE[resource];
}
