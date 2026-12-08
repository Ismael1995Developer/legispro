import { describe, expect, it } from "vitest";
import {
  decideMembershipRbac,
  deriveLegacyRole,
  membershipRbacData,
  RBAC_REASONS,
  type MembershipBackfillInput,
} from "./membership-rbac";

const A = "tenant-a";
const B = "tenant-b";

function input(
  over: {
    membership?: Partial<MembershipBackfillInput["membership"]>;
    user?: Partial<MembershipBackfillInput["user"]>;
  } & Partial<
    Pick<MembershipBackfillInput, "activeTenantIds" | "managerActiveInTenant">
  > = {},
): MembershipBackfillInput {
  return {
    membership: { tenantId: A, active: true, ...over.membership },
    user: {
      role: "LAWYER",
      roleId: 10,
      roleTenantId: A,
      roleName: "Advogado",
      primaryDepartmentId: 20,
      primaryDepartmentTenantId: A,
      managerId: 30,
      ...over.user,
    },
    activeTenantIds: over.activeTenantIds ?? [A],
    managerActiveInTenant: over.managerActiveInTenant ?? true,
  };
}

describe("decideMembershipRbac — um vínculo só", () => {
  it("copia cargo, papel, departamento, gestor e leva os overrides", () => {
    expect(decideMembershipRbac(input())).toEqual({
      status: "ACTIVE",
      reason: null,
      roleId: 10,
      legacyRole: "LAWYER",
      primaryDepartmentId: 20,
      managerUserId: 30,
      assignOverrides: true,
    });
  });

  it("preserva ADMIN legado sem cargo (acesso legítimo de hoje)", () => {
    const d = decideMembershipRbac(
      input({ user: { role: "ADMIN", roleId: null, roleTenantId: null } }),
    );
    expect(d.status).toBe("ACTIVE");
    expect(d.legacyRole).toBe("ADMIN");
    expect(d.roleId).toBeNull();
  });

  it("cargo de outro escritório → REVIEW, nada copiado", () => {
    const d = decideMembershipRbac(input({ user: { roleTenantId: B } }));
    expect(d).toMatchObject({
      status: "REVIEW",
      reason: RBAC_REASONS.ROLE_OTHER_TENANT,
      roleId: null,
      legacyRole: "AUTHOR",
      primaryDepartmentId: null,
      managerUserId: null,
      assignOverrides: false,
    });
  });

  it("cargo sem escritório (legado) → REVIEW", () => {
    const d = decideMembershipRbac(input({ user: { roleTenantId: null } }));
    expect(d.status).toBe("REVIEW");
    expect(d.reason).toBe(RBAC_REASONS.ROLE_NO_TENANT);
  });

  it("ADMIN com cargo de outro escritório não vira ADMIN aqui", () => {
    const d = decideMembershipRbac(
      input({
        user: { role: "ADMIN", roleName: "Administrador", roleTenantId: B },
      }),
    );
    expect(d.status).toBe("REVIEW");
    expect(d.legacyRole).toBe("AUTHOR");
  });

  it("vínculo inativo → REVIEW", () => {
    const d = decideMembershipRbac(input({ membership: { active: false } }));
    expect(d.status).toBe("REVIEW");
    expect(d.reason).toBe(RBAC_REASONS.INACTIVE);
  });

  it("departamento de outro escritório é descartado (estreita), com motivo", () => {
    const d = decideMembershipRbac(
      input({ user: { primaryDepartmentTenantId: B } }),
    );
    expect(d.status).toBe("ACTIVE");
    expect(d.primaryDepartmentId).toBeNull();
    expect(d.reason).toBe(RBAC_REASONS.DEPARTMENT_DROPPED);
  });

  it("departamento sem escritório (legado) também é descartado", () => {
    const d = decideMembershipRbac(
      input({ user: { primaryDepartmentTenantId: null } }),
    );
    expect(d.primaryDepartmentId).toBeNull();
    expect(d.reason).toBe(RBAC_REASONS.DEPARTMENT_DROPPED);
  });

  it("gestor sem vínculo ativo aqui é descartado", () => {
    const d = decideMembershipRbac(input({ managerActiveInTenant: false }));
    expect(d.managerUserId).toBeNull();
    expect(d.reason).toBe(RBAC_REASONS.MANAGER_DROPPED);
  });

  it("vários descartes somam os motivos", () => {
    const d = decideMembershipRbac(
      input({
        user: { primaryDepartmentTenantId: B },
        managerActiveInTenant: false,
      }),
    );
    expect(d.reason).toBe(
      `${RBAC_REASONS.DEPARTMENT_DROPPED},${RBAC_REASONS.MANAGER_DROPPED}`,
    );
  });

  it("papel legado desconhecido cai para AUTHOR, com motivo", () => {
    const d = decideMembershipRbac(input({ user: { role: "SUPERUSER" } }));
    expect(d.legacyRole).toBe("AUTHOR");
    expect(d.reason).toBe(RBAC_REASONS.UNKNOWN_ROLE);
  });
});

describe("decideMembershipRbac — mesma pessoa em dois escritórios", () => {
  const shared = { activeTenantIds: [A, B] };

  it("o vínculo do escritório do cargo recebe cargo e overrides", () => {
    const d = decideMembershipRbac(input(shared));
    expect(d.status).toBe("ACTIVE");
    expect(d.roleId).toBe(10);
    expect(d.assignOverrides).toBe(true);
  });

  it("o outro vínculo fica restrito — nada copiado indiscriminadamente", () => {
    const d = decideMembershipRbac(
      input({ ...shared, membership: { tenantId: B } }),
    );
    expect(d.status).toBe("REVIEW");
    expect(d.reason).toBe(RBAC_REASONS.ROLE_OTHER_TENANT);
    expect(d.assignOverrides).toBe(false);
  });

  it("sem cargo, nenhum dos vínculos sabe a quem pertence → REVIEW", () => {
    const d = decideMembershipRbac(
      input({ ...shared, user: { roleId: null, roleTenantId: null } }),
    );
    expect(d.status).toBe("REVIEW");
    expect(d.reason).toBe(RBAC_REASONS.AMBIGUOUS);
  });

  it("ADMIN legado com cargo que não é Administrador → REVIEW", () => {
    const d = decideMembershipRbac(
      input({ ...shared, user: { role: "ADMIN" } }),
    );
    expect(d.status).toBe("REVIEW");
    expect(d.reason).toBe(RBAC_REASONS.ROLE_MISMATCH);
  });

  it("ADMIN coerente com o cargo Administrador do próprio escritório vale", () => {
    const d = decideMembershipRbac(
      input({
        ...shared,
        user: { role: "ADMIN", roleName: "Administrador" },
      }),
    );
    expect(d.status).toBe("ACTIVE");
    expect(d.legacyRole).toBe("ADMIN");
  });

  it("o mesmo escritório repetido na lista não conta como compartilhado", () => {
    const d = decideMembershipRbac(
      input({
        activeTenantIds: [A, A],
        user: { roleId: null, roleTenantId: null },
      }),
    );
    expect(d.status).toBe("ACTIVE");
  });
});

describe("deriveLegacyRole e membershipRbacData", () => {
  it("só Administrador e Advogado têm papel próprio", () => {
    expect(deriveLegacyRole("Administrador")).toBe("ADMIN");
    expect(deriveLegacyRole("Advogado")).toBe("LAWYER");
    expect(deriveLegacyRole("Secretaria")).toBe("AUTHOR");
    expect(deriveLegacyRole(null)).toBe("AUTHOR");
  });

  it("a escrita da aplicação marca ACTIVE e limpa o motivo de revisão", () => {
    const now = new Date("2026-12-07T12:00:00Z");
    expect(
      membershipRbacData(
        {
          roleId: 1,
          legacyRole: "LAWYER",
          primaryDepartmentId: 2,
          managerUserId: 3,
        },
        now,
      ),
    ).toEqual({
      roleId: 1,
      legacyRole: "LAWYER",
      primaryDepartmentId: 2,
      managerUserId: 3,
      rbacStatus: "ACTIVE",
      rbacReviewReason: null,
      rbacSyncedAt: now,
    });
  });
});
