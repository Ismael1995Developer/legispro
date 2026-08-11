import { describe, expect, it } from "vitest";
import {
  can,
  computeEffectivePermissions,
  hasAnyPermissionExcept,
  hasCustomizations,
  type RawOverride,
  type RawRoleGrant,
} from "./engine";

describe("computeEffectivePermissions", () => {
  it("conjunto vazio quando não há template nem overrides", () => {
    const result = computeEffectivePermissions([], []);
    expect(result.size).toBe(0);
  });

  it("aplica o template do cargo com isOverride=false", () => {
    const template: RawRoleGrant[] = [
      { resource: "clients", action: "VIEW", scope: "DEPARTMENT" },
    ];
    const result = computeEffectivePermissions(template, []);
    expect(result.get("clients:view")).toEqual({
      scope: "DEPARTMENT",
      isOverride: false,
    });
  });

  it("ALLOW individual concede uma permissão que o template não dava", () => {
    const overrides: RawOverride[] = [
      { resource: "finance", action: "VIEW", effect: "ALLOW", scope: "SELF" },
    ];
    const result = computeEffectivePermissions([], overrides);
    expect(result.get("finance:view")).toEqual({
      scope: "SELF",
      isOverride: true,
    });
  });

  it("ALLOW individual substitui o escopo do template pela do override (Épico 26)", () => {
    const template: RawRoleGrant[] = [
      { resource: "clients", action: "VIEW", scope: "DEPARTMENT" },
    ];
    const overrides: RawOverride[] = [
      { resource: "clients", action: "VIEW", effect: "ALLOW", scope: "SELF" },
    ];
    const result = computeEffectivePermissions(template, overrides);
    expect(result.get("clients:view")).toEqual({
      scope: "SELF",
      isOverride: true,
    });
  });

  it("DENY explícito remove uma permissão que o template concedia — precedência máxima", () => {
    const template: RawRoleGrant[] = [
      { resource: "finance", action: "DELETE", scope: "ALL" },
    ];
    const overrides: RawOverride[] = [
      { resource: "finance", action: "DELETE", effect: "DENY", scope: null },
    ];
    const result = computeEffectivePermissions(template, overrides);
    expect(result.has("finance:delete")).toBe(false);
  });

  it("DENY sem grant correspondente no template é no-op — já era negado por padrão", () => {
    const overrides: RawOverride[] = [
      { resource: "finance", action: "DELETE", effect: "DENY", scope: null },
    ];
    const result = computeEffectivePermissions([], overrides);
    expect(result.size).toBe(0);
  });

  it("ALLOW sem scope explícito (null) vira ALL — nunca fica sem valor", () => {
    const overrides: RawOverride[] = [
      { resource: "articles", action: "PUBLISH", effect: "ALLOW", scope: null },
    ];
    const result = computeEffectivePermissions([], overrides);
    expect(result.get("articles:publish")?.scope).toBe("ALL");
  });

  it("resource:action combinam a ação com o recurso certo — sem vazamento cruzado", () => {
    const template: RawRoleGrant[] = [
      { resource: "clients", action: "VIEW", scope: "ALL" },
      { resource: "processes", action: "VIEW", scope: "DEPARTMENT" },
    ];
    const result = computeEffectivePermissions(template, []);
    expect(result.get("clients:view")?.scope).toBe("ALL");
    expect(result.get("processes:view")?.scope).toBe("DEPARTMENT");
    expect(result.has("clients:edit")).toBe(false);
  });

  it("vários overrides independentes (ALLOW e DENY simultâneos em recursos diferentes)", () => {
    const template: RawRoleGrant[] = [
      { resource: "clients", action: "VIEW", scope: "DEPARTMENT" },
      { resource: "finance", action: "VIEW", scope: "DEPARTMENT" },
    ];
    const overrides: RawOverride[] = [
      { resource: "finance", action: "VIEW", effect: "DENY", scope: null },
      { resource: "crm", action: "VIEW", effect: "ALLOW", scope: "ALL" },
    ];
    const result = computeEffectivePermissions(template, overrides);
    expect(result.has("finance:view")).toBe(false); // negado
    expect(result.get("clients:view")?.isOverride).toBe(false); // intocado
    expect(result.get("crm:view")).toEqual({ scope: "ALL", isOverride: true }); // concedido
  });
});

describe("can", () => {
  it("retorna o grant quando a permissão existe", () => {
    const set = computeEffectivePermissions(
      [{ resource: "clients", action: "VIEW", scope: "ALL" }],
      [],
    );
    expect(can(set, "clients", "VIEW")).toEqual({
      scope: "ALL",
      isOverride: false,
    });
  });

  it("retorna null quando a permissão não existe — ausência nunca é 'true' implícito", () => {
    const set = computeEffectivePermissions([], []);
    expect(can(set, "clients", "VIEW")).toBeNull();
  });

  it("é case-insensitive na ação (normaliza para minúsculo via permissionKey)", () => {
    const set = computeEffectivePermissions(
      [{ resource: "clients", action: "VIEW", scope: "ALL" }],
      [],
    );
    expect(can(set, "clients", "view")).toEqual({
      scope: "ALL",
      isOverride: false,
    });
  });
});

describe("hasAnyPermissionExcept", () => {
  it("true quando há permissão fora da lista de exclusão — 'é da equipe interna?'", () => {
    const set = computeEffectivePermissions(
      [{ resource: "dashboard", action: "VIEW", scope: "ALL" }],
      [],
    );
    expect(hasAnyPermissionExcept(set, ["articles"])).toBe(true);
  });

  it("false quando toda permissão presente está na lista de exclusão", () => {
    const set = computeEffectivePermissions(
      [{ resource: "articles", action: "VIEW", scope: "SELF" }],
      [],
    );
    expect(hasAnyPermissionExcept(set, ["articles"])).toBe(false);
  });

  it("false para conjunto vazio", () => {
    expect(
      hasAnyPermissionExcept(computeEffectivePermissions([], []), []),
    ).toBe(false);
  });
});

describe("hasCustomizations", () => {
  it("false quando tudo vem do template (nenhum override)", () => {
    const set = computeEffectivePermissions(
      [{ resource: "clients", action: "VIEW", scope: "ALL" }],
      [],
    );
    expect(hasCustomizations(set)).toBe(false);
  });

  it("true quando há ao menos um ALLOW individual — alimenta o indicador na UI", () => {
    const set = computeEffectivePermissions(
      [{ resource: "clients", action: "VIEW", scope: "ALL" }],
      [{ resource: "finance", action: "VIEW", effect: "ALLOW", scope: "SELF" }],
    );
    expect(hasCustomizations(set)).toBe(true);
  });

  it("DENY que remove a chave não deixa rastro de customização (a chave simplesmente some)", () => {
    const set = computeEffectivePermissions(
      [{ resource: "finance", action: "DELETE", scope: "ALL" }],
      [{ resource: "finance", action: "DELETE", effect: "DENY", scope: null }],
    );
    expect(hasCustomizations(set)).toBe(false);
  });
});
