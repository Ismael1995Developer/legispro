/**
 * A5.6 — modo somente leitura do escritório, decidido pela LeadForge e
 * aplicado aqui, no backend, num único lugar.
 *
 * A LeadForge manda `commercialMode: "read_only"` quando a assinatura venceu
 * a carência (ou não há direito de operar). O LegisPro grava `mode` junto dos
 * direitos (`Tenant.entitlements`) e, enquanto estiver em somente leitura:
 *
 *  - RECUSA (403, `code: "TENANT_READ_ONLY"`): cadastros, alterações,
 *    exclusões, importações e operações comerciais (ação diferente de
 *    VIEW/EXPORT numa rota de recurso; qualquer escrita HTTP fora das exceções);
 *  - PRESERVA: consulta e exportação dos dados, contratação/regularização da
 *    assinatura (`/api/painel/plano`), segurança da conta (`/api/painel/perfil`:
 *    senha, maioridade), pedido de suporte, preferências pessoais de tela e do
 *    Guia, avisos lidos e resposta de pesquisa.
 *
 * Nada é apagado; sair do modo é só a ponte voltar a mandar `normal`.
 * Duas camadas, ambas no servidor: (1) `requireTenantPermission` confere a
 * ação RBAC; (2) `resolveTenantContext` confere o método HTTP que o
 * middleware repassa — cobre as rotas que não passam por (1).
 */
import { AuthError } from "@/lib/auth";

export type CommercialMode = "normal" | "read_only";

export function commercialModeOf(raw: unknown): CommercialMode {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "normal";
  return (raw as { mode?: unknown }).mode === "read_only"
    ? "read_only"
    : "normal";
}

export function parseCommercialMode(value: unknown): CommercialMode | null {
  return value === "normal" || value === "read_only" ? value : null;
}

export class TenantReadOnlyError extends AuthError {
  payload = { code: "TENANT_READ_ONLY" as const };
  constructor() {
    super(
      "Seu plano está em modo somente leitura: você pode consultar e exportar os dados, mas não cadastrar nem alterar. Regularize a assinatura para voltar a operar.",
      403,
    );
    this.name = "TenantReadOnlyError";
  }
}

/** Ações RBAC que não alteram dado: seguem valendo em somente leitura. */
const READ_ACTIONS = new Set(["VIEW", "EXPORT"]);

/**
 * Escritas HTTP que continuam permitidas: regularizar a assinatura, cuidar da
 * própria conta, pedir suporte, preferências pessoais e leitura de avisos.
 */
export const READ_ONLY_WRITE_ALLOWLIST: readonly string[] = [
  "/api/painel/plano",
  "/api/painel/perfil",
  "/api/painel/suporte",
  "/api/painel/aprendizado",
  "/api/painel/notificacoes",
  "/api/painel/presenca",
  "/api/painel/comunicacao",
  "/api/painel/pesquisa",
  "/api/painel/acoes/preferencias",
  "/api/painel/dashboard/preferencias",
  "/api/painel/lembretes/marcar-visto",
  "/api/painel/vitals",
  "/api/auth/",
];

/** Exportações que usam POST/GET e não alteram nada. */
const EXPORT_PATH = /\/exportar(-completo)?(\/|$)/;

export function readOnlyWriteAllowed(pathname: string): boolean {
  if (EXPORT_PATH.test(pathname)) return true;
  return READ_ONLY_WRITE_ALLOWLIST.some(
    (prefix) =>
      pathname === prefix ||
      pathname.startsWith(`${prefix}/`) ||
      (prefix.endsWith("/") && pathname.startsWith(prefix)),
  );
}

/** Camada 1: a ação RBAC da rota altera dado? */
export function assertActionAllowed(
  tenant: { readOnly: boolean },
  action: string,
): void {
  if (tenant.readOnly && !READ_ACTIONS.has(action)) {
    throw new TenantReadOnlyError();
  }
}

/** Camada 2: o método HTTP repassado pelo middleware altera dado? */
export function assertRequestAllowed(
  tenant: { readOnly: boolean },
  request: { mutation: boolean; pathname: string | null },
): void {
  if (!tenant.readOnly || !request.mutation) return;
  if (request.pathname && readOnlyWriteAllowed(request.pathname)) return;
  throw new TenantReadOnlyError();
}

export { MUTATION_HEADER, PATH_HEADER } from "./read-only-headers";
