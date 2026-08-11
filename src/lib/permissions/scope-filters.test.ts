import { describe, expect, it } from "vitest";
import { processScopeWhere, type ScopeContext } from "./scope-filters";

const ctx: ScopeContext = { userId: 7, departmentPeerIds: [7, 8, 9] };

describe("processScopeWhere", () => {
  it("ALL não filtra nada (undefined = sem where adicional)", () => {
    expect(processScopeWhere("ALL", ctx)).toBeUndefined();
  });

  it("DEPARTMENT restringe aos pares do departamento (inclui o próprio usuário)", () => {
    expect(processScopeWhere("DEPARTMENT", ctx)).toEqual({
      responsibleLawyerId: { in: [7, 8, 9] },
    });
  });

  it("ASSIGNED restringe ao próprio usuário — Processo não tem noção de 'atribuído' separada de responsável", () => {
    expect(processScopeWhere("ASSIGNED", ctx)).toEqual({
      responsibleLawyerId: 7,
    });
  });

  it("SELF restringe ao próprio usuário", () => {
    expect(processScopeWhere("SELF", ctx)).toEqual({
      responsibleLawyerId: 7,
    });
  });

  it("DEPARTMENT sem colegas ainda restringe à lista recebida (nunca vira ALL por engano)", () => {
    const solo: ScopeContext = { userId: 7, departmentPeerIds: [7] };
    expect(processScopeWhere("DEPARTMENT", solo)).toEqual({
      responsibleLawyerId: { in: [7] },
    });
  });
});
