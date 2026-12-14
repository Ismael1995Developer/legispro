"use client";

/**
 * Etapa 2 (B) — estado do formulário de usuário, sem React.
 *
 * Mantém o contrato de `POST /api/painel/usuarios` e `PUT /api/painel/
 * usuarios/:id` exatamente como antes das abas: `buildUserPayload` monta o
 * mesmo objeto que o `handleSave` antigo, e `permissions` continua sendo a
 * matriz completa de `grantMapToDesiredUserGrants` (o repositório substitui
 * todos os overrides pelo estado enviado).
 */
import type { UserDetailDTO } from "@/lib/users/types";
import {
  effectivePermissionsToMap,
  grantMapToDesiredUserGrants,
  grantMapToRoleGrants,
  type GrantMap,
} from "./PermissionMatrix";

export interface UserFormState {
  /** Pessoa ou agente de IA; não muda depois de criado. */
  kind: "HUMAN" | "AI";
  name: string;
  email: string;
  phone: string;
  jobRoleId: string;
  primaryDepartmentId: string;
  additionalDepartmentIds: number[];
  managerId: string;
  status: string;
  bookable: boolean;
  adminNotes: string;
  password: string;
  grants: GrantMap;
}

/** Abas do cadastro. As reservadas ficam fora da tela até existirem. */
export type UserTabId =
  | "geral"
  | "organizacao"
  | "permissoes"
  | "seguranca"
  // Reservadas para etapas futuras (chaves de API, MCP e autorização de
  // agentes IA). Não há autenticação de agentes implementada.
  | "api"
  | "mcp"
  | "agentes";

export interface UserTabDefinition {
  id: UserTabId;
  label: string;
  /** `false` = reservada: não aparece nem recebe foco. */
  available: boolean;
}

export const USER_TABS: readonly UserTabDefinition[] = [
  { id: "geral", label: "Dados gerais", available: true },
  { id: "organizacao", label: "Organização", available: true },
  { id: "permissoes", label: "Permissões", available: true },
  { id: "seguranca", label: "Segurança", available: true },
  { id: "api", label: "API", available: false },
  { id: "mcp", label: "MCP", available: false },
  { id: "agentes", label: "Agentes IA", available: false },
];

export const VISIBLE_USER_TABS = USER_TABS.filter((tab) => tab.available);

/** Agente de IA não tem login: a aba Segurança não existe para ele. */
export const AGENT_USER_TABS = VISIBLE_USER_TABS.filter(
  (tab) => tab.id !== "seguranca",
);

export const EMPTY_USER_FORM: UserFormState = {
  kind: "HUMAN",
  name: "",
  email: "",
  phone: "",
  jobRoleId: "",
  primaryDepartmentId: "",
  additionalDepartmentIds: [],
  managerId: "",
  status: "INVITED",
  bookable: false,
  adminNotes: "",
  password: "",
  grants: {},
};

export function formFromDetail(u: UserDetailDTO): UserFormState {
  return {
    kind: u.kind === "AI" ? "AI" : "HUMAN",
    name: u.name,
    email: u.email,
    phone: u.phone ?? "",
    jobRoleId: u.jobRoleId?.toString() ?? "",
    primaryDepartmentId: u.primaryDepartmentId?.toString() ?? "",
    additionalDepartmentIds: u.additionalDepartmentIds,
    managerId: u.managerId?.toString() ?? "",
    status: u.status,
    bookable: u.bookable,
    adminNotes: u.adminNotes ?? "",
    password: "",
    grants: effectivePermissionsToMap(u.permissions),
  };
}

/** Corpo do POST/PUT — idêntico ao contrato anterior às abas. */
export function buildUserPayload(f: UserFormState) {
  return {
    name: f.name,
    email: f.email,
    phone: f.phone || undefined,
    jobRoleId: f.jobRoleId ? Number(f.jobRoleId) : undefined,
    primaryDepartmentId: f.primaryDepartmentId
      ? Number(f.primaryDepartmentId)
      : undefined,
    additionalDepartmentIds: f.additionalDepartmentIds,
    managerId: f.managerId ? Number(f.managerId) : undefined,
    bookable: f.bookable,
    adminNotes: f.adminNotes || undefined,
    status: f.status,
    password: f.password || undefined,
    permissions: grantMapToDesiredUserGrants(f.grants),
  };
}

/** Corpo do POST/PUT de agente de IA: só o que o agente tem. O departamento
 * principal vem primeiro; as permissões são só as concedidas. */
export function buildAgentPayload(f: UserFormState) {
  const primary = Number(f.primaryDepartmentId);
  return {
    kind: "AI" as const,
    name: f.name,
    adminNotes: f.adminNotes || undefined,
    departmentIds: [
      primary,
      ...f.additionalDepartmentIds.filter((id) => id !== primary),
    ],
    permissions: grantMapToRoleGrants(f.grants),
  };
}

/** Troca o tipo no cadastro novo. Cargo, permissões e acesso são limpos: o
 * que valia para um tipo não passa despercebido para o outro. */
export function withKind(
  f: UserFormState,
  kind: UserFormState["kind"],
): UserFormState {
  if (f.kind === kind) return f;
  return {
    ...EMPTY_USER_FORM,
    kind,
    status: kind === "AI" ? "SUSPENDED" : EMPTY_USER_FORM.status,
    name: f.name,
    adminNotes: f.adminNotes,
    primaryDepartmentId: f.primaryDepartmentId,
    additionalDepartmentIds: f.additionalDepartmentIds,
  };
}

/** Forma estável para comparar (ordem de departamentos e de chaves não
 * conta como alteração). */
function canonical(f: UserFormState): string {
  const grants = Object.keys(f.grants)
    .sort()
    .map((key) => [key, f.grants[key]]);
  return JSON.stringify({
    ...f,
    additionalDepartmentIds: [...f.additionalDepartmentIds].sort(
      (a, b) => a - b,
    ),
    grants,
  });
}

export function isFormDirty(
  initial: UserFormState,
  current: UserFormState,
): boolean {
  return canonical(initial) !== canonical(current);
}

/** Abas com alteração ainda não salva (para o marcador na aba). */
export function dirtyTabs(
  initial: UserFormState,
  current: UserFormState,
): Set<UserTabId> {
  const out = new Set<UserTabId>();
  const changed = (keys: Array<keyof UserFormState>) =>
    keys.some(
      (k) =>
        JSON.stringify(
          k === "additionalDepartmentIds"
            ? [...initial[k]].sort((a, b) => a - b)
            : initial[k],
        ) !==
        JSON.stringify(
          k === "additionalDepartmentIds"
            ? [...current[k]].sort((a, b) => a - b)
            : current[k],
        ),
    );
  if (
    changed([
      "kind",
      "name",
      "email",
      "phone",
      "status",
      "bookable",
      "adminNotes",
    ])
  )
    out.add("geral");
  if (
    changed([
      "jobRoleId",
      "primaryDepartmentId",
      "additionalDepartmentIds",
      "managerId",
    ])
  )
    out.add("organizacao");
  if (
    canonical({ ...EMPTY_USER_FORM, grants: initial.grants }) !==
    canonical({ ...EMPTY_USER_FORM, grants: current.grants })
  )
    out.add("permissoes");
  if (changed(["password"])) out.add("seguranca");
  return out;
}

export interface UserFormError {
  tab: UserTabId;
  field: "name" | "email" | "password" | "departamento";
  message: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Validação no cliente (o servidor continua validando tudo). Devolve a
 * aba do primeiro erro para a tela abrir nela. */
export function validateUserForm(f: UserFormState): UserFormError | null {
  if (!f.name.trim()) {
    return { tab: "geral", field: "name", message: "Informe o nome." };
  }
  if (f.kind === "AI") {
    return f.primaryDepartmentId
      ? null
      : {
          tab: "organizacao",
          field: "departamento",
          message: "Escolha o departamento principal do agente.",
        };
  }
  if (!EMAIL_RE.test(f.email.trim())) {
    return {
      tab: "geral",
      field: "email",
      message: "Informe um e-mail válido.",
    };
  }
  if (f.password && f.password.length < 8) {
    return {
      tab: "seguranca",
      field: "password",
      message: "A senha precisa ter ao menos 8 caracteres.",
    };
  }
  return null;
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "";
  return (first + last).toUpperCase();
}
