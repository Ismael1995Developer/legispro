/**
 * Etapa 2 (B) — cadastro de usuários em abas. Garante que a mudança visual
 * não muda o contrato da API nem concede permissão sozinha.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RESOURCE_CATALOG, permissionKey } from "@/lib/permissions/catalog";
import type { UserDetailDTO } from "@/lib/users/types";
import PermissionMatrix, {
  SCOPE_DESCRIPTIONS,
  filterCatalog,
  grantMapToDesiredUserGrants,
  matrixKey,
  summarizeGrants,
  withToggledAction,
  type GrantMap,
} from "./PermissionMatrix";
import UserTabs from "./UserTabs";
import {
  AGENT_USER_TABS,
  EMPTY_USER_FORM,
  USER_TABS,
  VISIBLE_USER_TABS,
  buildAgentPayload,
  buildUserPayload,
  dirtyTabs,
  formFromDetail,
  initialsOf,
  isFormDirty,
  validateUserForm,
  withKind,
  type UserFormState,
} from "./user-form";
import { UserDrawer } from "../UserManager";
import {
  AGENT_RESOURCE_CATALOG,
  AGENT_SCOPES,
} from "@/lib/permissions/agent-policy";
import { agentSchema } from "@/lib/users/validation";

const TOTAL_ACTIONS = RESOURCE_CATALOG.reduce(
  (sum, def) => sum + def.actions.length,
  0,
);

/** Cópia literal do `handleSave` anterior às abas (contrato de referência). */
function legacyPayload(s: UserFormState) {
  return {
    name: s.name,
    email: s.email,
    phone: s.phone || undefined,
    jobRoleId: s.jobRoleId ? Number(s.jobRoleId) : undefined,
    primaryDepartmentId: s.primaryDepartmentId
      ? Number(s.primaryDepartmentId)
      : undefined,
    additionalDepartmentIds: s.additionalDepartmentIds,
    managerId: s.managerId ? Number(s.managerId) : undefined,
    bookable: s.bookable,
    adminNotes: s.adminNotes || undefined,
    status: s.status,
    password: s.password || undefined,
    permissions: grantMapToDesiredUserGrants(s.grants),
  };
}

function detail(overrides: Partial<UserDetailDTO> = {}): UserDetailDTO {
  return {
    id: 7,
    kind: "HUMAN",
    name: "Pessoa Teste",
    email: "pessoa@example.test",
    phone: null,
    status: "ACTIVE",
    bookable: true,
    adminNotes: null,
    jobRoleId: 3,
    jobRoleName: "Advogado",
    primaryDepartmentId: 2,
    primaryDepartmentName: "Cível",
    additionalDepartmentIds: [5, 4],
    managerId: null,
    managerName: null,
    accessUnderReview: false,
    mustChangePassword: false,
    lastLoginAt: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    postCount: 0,
    permissions: {
      [permissionKey("clients", "VIEW")]: {
        granted: true,
        scope: "DEPARTMENT",
        isOverride: false,
      },
      [permissionKey("clients", "DELETE")]: {
        granted: false,
        scope: "ALL",
        isOverride: true,
      },
      [permissionKey("dashboard", "VIEW")]: {
        granted: true,
        scope: "ALL",
        isOverride: true,
      },
    },
    pendingItems: {
      actions: 0,
      processes: 0,
      deadlines: 0,
      hearings: 0,
      agreements: 0,
      attendances: 0,
    },
    ...overrides,
  };
}

describe("contrato da API de usuários preservado", () => {
  it("payload igual ao do formulário anterior (criação e edição)", () => {
    const filled: UserFormState = {
      ...formFromDetail(detail()),
      phone: "",
      adminNotes: "",
      password: "senha-segura-1",
    };
    expect(buildUserPayload(filled)).toEqual(legacyPayload(filled));
    expect(buildUserPayload(EMPTY_USER_FORM)).toEqual(
      legacyPayload(EMPTY_USER_FORM),
    );
  });

  it("formulário vazio não concede nenhuma permissão", () => {
    const payload = buildUserPayload(EMPTY_USER_FORM);
    expect(payload.permissions).toHaveLength(TOTAL_ACTIONS);
    expect(payload.permissions.filter((p) => p.granted)).toEqual([]);
  });

  it("editar e salvar sem mexer preserva exatamente as permissões efetivas", () => {
    const form = formFromDetail(detail());
    const granted = buildUserPayload(form)
      .permissions.filter((p) => p.granted)
      .map((p) => `${p.resource}:${p.action}:${p.scope}`)
      .sort();
    expect(granted).toEqual(["clients:VIEW:DEPARTMENT", "dashboard:VIEW:ALL"]);
  });
});

describe("alterações não salvas", () => {
  it("nada mudou → limpo; ordem de departamentos não conta", () => {
    const a = formFromDetail(detail());
    const b = { ...a, additionalDepartmentIds: [4, 5] };
    expect(isFormDirty(a, a)).toBe(false);
    expect(isFormDirty(a, b)).toBe(false);
    expect(dirtyTabs(a, b).size).toBe(0);
  });

  it("marca e desmarca a mesma permissão → volta a ficar limpo", () => {
    const a = formFromDetail(detail());
    const def = RESOURCE_CATALOG.find((d) => d.resource === "clients")!;
    const on = withToggledAction(a.grants, def, "EDIT");
    expect(isFormDirty(a, { ...a, grants: on })).toBe(true);
    const off = withToggledAction(on, def, "EDIT");
    expect(isFormDirty(a, { ...a, grants: off })).toBe(false);
  });

  it("indica a aba de cada alteração", () => {
    const a = formFromDetail(detail());
    expect([...dirtyTabs(a, { ...a, name: "Outro" })]).toEqual(["geral"]);
    expect([...dirtyTabs(a, { ...a, managerId: "9" })]).toEqual([
      "organizacao",
    ]);
    expect([...dirtyTabs(a, { ...a, grants: {} })]).toEqual(["permissoes"]);
    expect([...dirtyTabs(a, { ...a, password: "12345678" })]).toEqual([
      "seguranca",
    ]);
  });
});

describe("validação leva à aba do erro", () => {
  it("nome, e-mail e senha", () => {
    const ok: UserFormState = {
      ...EMPTY_USER_FORM,
      name: "Ana",
      email: "ana@example.test",
    };
    expect(validateUserForm(ok)).toBeNull();
    expect(validateUserForm({ ...ok, name: "  " })?.tab).toBe("geral");
    expect(validateUserForm({ ...ok, email: "ana@" })?.field).toBe("email");
    expect(validateUserForm({ ...ok, password: "curta" })?.tab).toBe(
      "seguranca",
    );
    expect(validateUserForm({ ...ok, password: "12345678" })).toBeNull();
  });
});

describe("abas", () => {
  it("quatro abas visíveis; API, MCP e Agentes IA só reservadas", () => {
    expect(VISIBLE_USER_TABS.map((t) => t.label)).toEqual([
      "Dados gerais",
      "Organização",
      "Permissões",
      "Segurança",
    ]);
    expect(USER_TABS.filter((t) => !t.available).map((t) => t.id)).toEqual([
      "api",
      "mcp",
      "agentes",
    ]);
  });

  it("tablist acessível com foco itinerante", () => {
    const html = renderToStaticMarkup(
      createElement(UserTabs, {
        tabs: VISIBLE_USER_TABS,
        active: "permissoes",
        onChange: () => {},
        idPrefix: "t",
      }),
    );
    expect(html).toContain('role="tablist"');
    expect(html.match(/role="tab"/g)).toHaveLength(4);
    expect(html.match(/aria-selected="true"/g)).toHaveLength(1);
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(html).toContain('aria-controls="t-panel-permissoes"');
    expect(html).not.toMatch(/MCP|Agentes IA/);
  });

  it("iniciais do avatar", () => {
    expect(initialsOf("Ana Maria Souza")).toBe("AS");
    expect(initialsOf("ana")).toBe("A");
    expect(initialsOf("  ")).toBe("?");
  });
});

describe("matriz de permissões", () => {
  it("resumo conta o que está concedido, por módulo", () => {
    const grants: GrantMap = {
      [matrixKey("clients", "VIEW")]: "ALL",
      [matrixKey("dashboard", "VIEW")]: "ALL",
    };
    const s = summarizeGrants(grants);
    expect(s.total).toBe(TOTAL_ACTIONS);
    expect(s.granted).toBe(2);
    expect(s.groups.find((g) => g.group === "Gestão")?.granted).toBe(2);
  });

  it("busca ignora acento e acha por módulo ou ação", () => {
    expect(filterCatalog("").length).toBe(RESOURCE_CATALOG.length);
    const gestao = filterCatalog("gestao");
    expect(gestao.length).toBe(
      RESOURCE_CATALOG.filter((d) => d.group === "Gestão").length,
    );
    expect(gestao.every((d) => d.group === "Gestão")).toBe(true);
    expect(filterCatalog("clientes").map((d) => d.resource)).toContain(
      "clients",
    );
    expect(filterCatalog("zzz-nada")).toEqual([]);
  });

  it("todo alcance tem descrição simples", () => {
    for (const text of Object.values(SCOPE_DESCRIPTIONS)) {
      expect(text.length).toBeGreaterThan(10);
    }
  });

  it("módulos começam recolhidos, com busca e resumo", () => {
    const html = renderToStaticMarkup(
      createElement(PermissionMatrix, { grants: {}, onChange: () => {} }),
    );
    expect(html).toContain("Buscar permissão");
    expect(html).toContain("0</strong> de");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('aria-expanded="true"');
    expect(html).toContain("O que significa cada alcance?");
  });
});

describe("agente de IA no formulário", () => {
  const agent: UserFormState = {
    ...EMPTY_USER_FORM,
    kind: "AI",
    name: "Agente Exemplo",
    primaryDepartmentId: "3",
    additionalDepartmentIds: [5, 3],
    grants: { [matrixKey("processes", "VIEW")]: "DEPARTMENT" },
  };

  it("envia só o que o agente tem, com o principal primeiro e sem repetir", () => {
    const payload = buildAgentPayload(agent);
    expect(payload).toEqual({
      kind: "AI",
      name: "Agente Exemplo",
      adminNotes: undefined,
      departmentIds: [3, 5],
      permissions: [
        { resource: "processes", action: "VIEW", scope: "DEPARTMENT" },
      ],
    });
    // O servidor aceita exatamente este corpo.
    expect(agentSchema.safeParse(payload).success).toBe(true);
  });

  it("trocar o tipo limpa cargo, acesso e permissões", () => {
    const person: UserFormState = {
      ...EMPTY_USER_FORM,
      name: "Nome",
      email: "p@example.test",
      jobRoleId: "1",
      managerId: "2",
      password: "Senha#Exemplo1",
      grants: { [matrixKey("users", "MANAGE")]: "ALL" },
    };
    const next = withKind(person, "AI");
    expect(next).toMatchObject({
      kind: "AI",
      name: "Nome",
      email: "",
      jobRoleId: "",
      managerId: "",
      password: "",
      status: "SUSPENDED",
      grants: {},
    });
    expect(withKind(next, "HUMAN")).toMatchObject({ status: "INVITED" });
  });

  it("exige departamento, não e-mail", () => {
    expect(validateUserForm(agent)).toBeNull();
    expect(
      validateUserForm({ ...agent, primaryDepartmentId: "" }),
    ).toMatchObject({ tab: "organizacao", field: "departamento" });
  });

  it("não tem aba Segurança", () => {
    expect(AGENT_USER_TABS.map((t) => t.id)).toEqual([
      "geral",
      "organizacao",
      "permissoes",
    ]);
  });

  it("a matriz do agente só oferece os recursos e alcances permitidos", () => {
    const html = renderToStaticMarkup(
      createElement(PermissionMatrix, {
        grants: {},
        onChange: () => {},
        catalog: AGENT_RESOURCE_CATALOG,
        scopes: AGENT_SCOPES,
      }),
    );
    const total = AGENT_RESOURCE_CATALOG.reduce(
      (sum, def) => sum + def.actions.length,
      0,
    );
    expect(html).toContain(`${total} permissões concedidas`);
    expect(html).not.toContain("Todos os registros do escritório");
  });
});

describe("gaveta de usuário", () => {
  const props = {
    userId: null,
    currentUserId: 1,
    roles: [],
    departments: [],
    basicUsers: [],
    onClose: () => {},
    onSaved: () => {},
  };

  it("novo usuário: diálogo rotulado, abas e rodapé fixo com Salvar/Cancelar", () => {
    const html = renderToStaticMarkup(createElement(UserDrawer, props));
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("Dados gerais");
    expect(html).toContain("Nenhuma alteração pendente");
    expect(html).toMatch(/data-drawer-footer[\s\S]*Cancelar[\s\S]*Salvar/);
    // Sem <header>/<footer>: o CSS global do site estiliza essas tags.
    expect(html).not.toMatch(/<(header|footer)[\s>]/);
    // Só a aba ativa aparece; as outras ficam no DOM, ocultas.
    expect(html.match(/role="tabpanel"/g)).toHaveLength(4);
    expect(html.match(/role="tabpanel"[^>]*hidden/g)).toHaveLength(3);
    // Campos rotulados.
    for (const label of ["Nome", "E-mail", "Telefone", "Status"]) {
      expect(html).toContain(label);
    }
    expect(html).toMatch(/<label for="[^"]+-name"/);
  });

  it("só oferece agente de IA com o recurso contratado e para administrador", () => {
    const render = (agents: object | null) =>
      renderToStaticMarkup(
        createElement(UserDrawer, { ...props, agents: agents as never }),
      );
    const base = { limit: 2, used: 1 };
    expect(render({ ...base, enabled: true, canManage: true })).toContain(
      "Agente de IA",
    );
    for (const agents of [
      null,
      { ...base, enabled: false, canManage: true },
      { ...base, enabled: true, canManage: false },
    ]) {
      expect(render(agents)).not.toContain("Agente de IA");
    }
  });
});
