/**
 * A5.1A — escopo SUBORDINATES, departamento responsável e o ponto único
 * `isRecordInScope`. Regra de ouro: um escopo sem dado no contexto nunca
 * amplia (cai para "só o próprio").
 */
import { describe, expect, it } from "vitest";
import {
  agreementScopeWhere,
  isOwnerInScope,
  isRecordInScope,
  leadScopeWhere,
  processScopeWhere,
  type ScopeContext,
} from "./scope-filters";
import { PERMISSION_SCOPES, SCOPE_LABELS } from "./catalog";

const ctx: ScopeContext = {
  userId: 7,
  departmentPeerIds: [7, 8],
  departmentIds: [3],
  subordinateIds: [7, 20, 21],
};

describe("SUBORDINATES (minha equipe)", () => {
  it("está no catálogo com rótulo", () => {
    expect(PERMISSION_SCOPES).toContain("SUBORDINATES");
    expect(SCOPE_LABELS.SUBORDINATES).toBe("Minha equipe");
  });

  it("filtra pelo dono em todo recurso escopado", () => {
    expect(processScopeWhere("SUBORDINATES", ctx)).toEqual({
      responsibleLawyerId: { in: [7, 20, 21] },
    });
    expect(leadScopeWhere("SUBORDINATES", ctx)).toEqual({
      assignedToId: { in: [7, 20, 21] },
    });
    expect(agreementScopeWhere("SUBORDINATES", ctx)).toEqual({
      responsibleId: { in: [7, 20, 21] },
    });
  });

  it("sem lista no contexto (rota antiga) cai para o próprio usuário", () => {
    const legacy: ScopeContext = { userId: 7, departmentPeerIds: [] };
    expect(processScopeWhere("SUBORDINATES", legacy)).toEqual({
      responsibleLawyerId: { in: [7] },
    });
    expect(isOwnerInScope("SUBORDINATES", 20, legacy)).toBe(false);
    expect(isOwnerInScope("SUBORDINATES", 7, legacy)).toBe(true);
  });

  it("ponto único concorda com o filtro", () => {
    expect(isOwnerInScope("SUBORDINATES", 21, ctx)).toBe(true);
    expect(isOwnerInScope("SUBORDINATES", 8, ctx)).toBe(false);
  });
});

describe("isRecordInScope (clientes e processos)", () => {
  it("DEPARTMENT: entra pelo departamento definido por pessoa ou herdado", () => {
    for (const departmentSource of ["MANUAL", "RESPONSAVEL"]) {
      expect(
        isRecordInScope(
          "DEPARTMENT",
          { responsibleLawyerId: 99, departmentId: 3, departmentSource },
          ctx,
        ),
      ).toBe(true);
    }
  });

  it("DEPARTMENT: backfill sem vínculo (PRINCIPAL) não abre o escopo", () => {
    expect(
      isRecordInScope(
        "DEPARTMENT",
        {
          responsibleLawyerId: 99,
          departmentId: 3,
          departmentSource: "PRINCIPAL",
        },
        ctx,
      ),
    ).toBe(false);
  });

  it("DEPARTMENT: responsável colega continua valendo (regra anterior)", () => {
    expect(
      isRecordInScope(
        "DEPARTMENT",
        {
          responsibleLawyerId: 8,
          departmentId: 50,
          departmentSource: "MANUAL",
        },
        ctx,
      ),
    ).toBe(true);
  });

  it("SELF/ASSIGNED ignoram o departamento", () => {
    for (const scope of ["SELF", "ASSIGNED"] as const) {
      expect(
        isRecordInScope(
          scope,
          {
            responsibleLawyerId: 99,
            departmentId: 3,
            departmentSource: "MANUAL",
          },
          ctx,
        ),
      ).toBe(false);
    }
  });

  it("sem departamentos no contexto, DEPARTMENT não entra pelo departamento", () => {
    expect(
      isRecordInScope(
        "DEPARTMENT",
        {
          responsibleLawyerId: 99,
          departmentId: 3,
          departmentSource: "MANUAL",
        },
        { userId: 7, departmentPeerIds: [7] },
      ),
    ).toBe(false);
  });

  it("ALL vê tudo; registro sem dono nem departamento nega fora do ALL", () => {
    expect(isRecordInScope("ALL", { responsibleLawyerId: null }, ctx)).toBe(
      true,
    );
    expect(
      isRecordInScope("DEPARTMENT", { responsibleLawyerId: null }, ctx),
    ).toBe(false);
  });
});
