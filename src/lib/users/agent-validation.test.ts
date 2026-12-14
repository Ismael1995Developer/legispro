import { describe, expect, it } from "vitest";
import {
  agentSchema,
  agentStatusSchema,
  createUserSchema,
  updateUserSchema,
} from "./validation";

const valid = {
  kind: "AI",
  name: "Agente Exemplo",
  departmentIds: [3, 5],
  permissions: [{ resource: "processes", action: "VIEW", scope: "DEPARTMENT" }],
};

describe("agentSchema", () => {
  it("aceita o cadastro mínimo e nasce sem permissão quando a lista não vem", () => {
    expect(agentSchema.parse(valid).departmentIds).toEqual([3, 5]);
    const { permissions: _omit, ...rest } = valid;
    void _omit;
    expect(agentSchema.parse(rest).permissions).toEqual([]);
  });

  it.each([
    ["email", "a@exemplo.test"],
    ["password", "Senha#Exemplo1"],
    ["jobRoleId", 1],
    ["managerId", 1],
    ["bookable", true],
    ["status", "ACTIVE"],
    ["role", "ADMIN"],
    ["tenantId", "outro"],
  ])("recusa o campo %s em vez de ignorar", (key, value) => {
    expect(agentSchema.safeParse({ ...valid, [key]: value }).success).toBe(
      false,
    );
  });

  it("exige departamento, sem repetição", () => {
    for (const departmentIds of [[], [3, 3], undefined]) {
      expect(agentSchema.safeParse({ ...valid, departmentIds }).success).toBe(
        false,
      );
    }
  });

  it.each([
    { resource: "users", action: "VIEW", scope: "DEPARTMENT" },
    { resource: "processes", action: "VIEW", scope: "ALL" },
    { resource: "processes", action: "VIEW", scope: "SUBORDINATES" },
    { resource: "processes", action: "VIEW" },
    { resource: "settings", action: "VIEW", scope: "SELF" },
  ])("recusa a permissão %j", (grant) => {
    expect(
      agentSchema.safeParse({ ...valid, permissions: [grant] }).success,
    ).toBe(false);
  });

  it("recusa a mesma permissão duas vezes", () => {
    const grant = valid.permissions[0];
    expect(
      agentSchema.safeParse({
        ...valid,
        permissions: [grant, { ...grant, scope: "SELF" }],
      }).success,
    ).toBe(false);
  });

  it("status só por ativar, suspender e revogar", () => {
    expect(agentStatusSchema.safeParse({ action: "activate" }).success).toBe(
      true,
    );
    expect(agentStatusSchema.safeParse({ action: "ACTIVE" }).success).toBe(
      false,
    );
  });
});

describe("esquemas de pessoa", () => {
  it("outro valor em kind é erro, não vira pessoa com login", () => {
    const person = {
      name: "Pessoa",
      email: "p@exemplo.test",
      status: "ACTIVE",
    };
    for (const schema of [createUserSchema, updateUserSchema]) {
      expect(schema.safeParse(person).success).toBe(true);
      expect(schema.safeParse({ ...person, kind: "HUMAN" }).success).toBe(true);
      expect(schema.safeParse({ ...person, kind: "AI" }).success).toBe(false);
      expect(schema.safeParse({ ...person, kind: "ai" }).success).toBe(false);
    }
  });
});
