import { describe, expect, it } from "vitest";
import {
  AGENT_BLOCKED_RESOURCES,
  AGENT_RESOURCE_CATALOG,
  isAgentGrantAllowed,
} from "./agent-policy";
import { RESOURCE_CATALOG } from "./catalog";

describe("agent-policy — teto do agente de IA", () => {
  it("administração, dados em massa e artigos nunca entram, com nenhum alcance", () => {
    for (const resource of AGENT_BLOCKED_RESOURCES) {
      const def = RESOURCE_CATALOG.find((d) => d.resource === resource);
      for (const action of def?.actions ?? ["VIEW"]) {
        for (const scope of ["SELF", "ASSIGNED", "DEPARTMENT", "ALL"]) {
          expect(isAgentGrantAllowed(resource, action, scope)).toBe(false);
        }
      }
    }
  });

  it("todo recurso oferecido tem alcance; os sem alcance ficam de fora", () => {
    expect(AGENT_RESOURCE_CATALOG.length).toBeGreaterThan(0);
    for (const def of RESOURCE_CATALOG.filter((d) => !d.scoped)) {
      expect(isAgentGrantAllowed(def.resource, def.actions[0], "SELF")).toBe(
        false,
      );
    }
  });

  it("aceita SELF, ASSIGNED e DEPARTMENT; recusa ALL, SUBORDINATES e ausente", () => {
    for (const scope of ["SELF", "ASSIGNED", "DEPARTMENT"]) {
      expect(isAgentGrantAllowed("processes", "VIEW", scope)).toBe(true);
    }
    for (const scope of ["ALL", "SUBORDINATES", "", null, undefined, "xpto"]) {
      expect(isAgentGrantAllowed("processes", "VIEW", scope)).toBe(false);
    }
  });

  it("recusa recurso e ação inexistentes; a ação vale como na chave", () => {
    expect(isAgentGrantAllowed("xpto", "VIEW", "SELF")).toBe(false);
    expect(isAgentGrantAllowed("processes", "XPTO", "SELF")).toBe(false);
    expect(isAgentGrantAllowed("processes", "view", "SELF")).toBe(true);
  });
});
