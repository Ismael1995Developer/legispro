import { describe, expect, it } from "vitest";
import {
  assertResourceEnabled,
  enabledModuleKeys,
  isResourceEnabled,
  normalizeModuleList,
  parseEntitlements,
} from "./entitlements";
import { RESOURCE_MODULE } from "./catalog";
import { RESOURCE_CATALOG } from "@/lib/permissions/catalog";

describe("parseEntitlements", () => {
  it("null/undefined = tenant sem plano registrado, todos os módulos", () => {
    expect(parseEntitlements(null)).toBeNull();
    expect(parseEntitlements(undefined)).toBeNull();
    // Feature-043: 5 módulos (com o sij); tenant sem plano segue com todos.
    expect(enabledModuleKeys(null)).toHaveLength(5);
  });

  it("lê a lista e sempre inclui o essencial", () => {
    const m = parseEntitlements({ modules: ["processos"] });
    expect(m && [...m].sort()).toEqual(["essencial", "processos"]);
  });

  it("ignora módulos desconhecidos", () => {
    const m = parseEntitlements({ modules: ["processos", "xpto"] });
    expect(m && [...m].sort()).toEqual(["essencial", "processos"]);
  });

  it("JSON malformado falha fechado: só o essencial", () => {
    for (const bad of ["x", 3, [], {}, { modules: "processos" }]) {
      const m = parseEntitlements(bad);
      expect(m && [...m]).toEqual(["essencial"]);
    }
  });
});

describe("isResourceEnabled / assertResourceEnabled", () => {
  const free = parseEntitlements({ modules: [] });

  it("módulo fora do plano é negado, o essencial passa", () => {
    expect(isResourceEnabled(free, "clients")).toBe(true);
    expect(isResourceEnabled(free, "processes")).toBe(false);
    expect(isResourceEnabled(free, "finance")).toBe(false);
    expect(isResourceEnabled(free, "documents")).toBe(false);
  });

  it("sem plano registrado libera tudo", () => {
    expect(isResourceEnabled(null, "finance")).toBe(true);
  });

  it("lança 403 com o nome do módulo", () => {
    expect(() => assertResourceEnabled(free, "finance")).toThrowError(
      /Honorários/,
    );
    try {
      assertResourceEnabled(free, "finance");
    } catch (e) {
      expect((e as { status?: number }).status).toBe(403);
    }
  });
});

describe("normalizeModuleList", () => {
  it("aceita só lista de módulos conhecidos, sem repetição", () => {
    expect(
      normalizeModuleList(["essencial", "essencial", "honorarios"]),
    ).toEqual(["essencial", "honorarios"]);
    expect(normalizeModuleList(["essencial", "x"])).toBeNull();
    expect(normalizeModuleList("essencial")).toBeNull();
  });
});

describe("catálogo de módulos", () => {
  it("todo recurso do catálogo RBAC pertence a um módulo", () => {
    const sem = RESOURCE_CATALOG.map((r) => r.resource).filter(
      (r) => !(r in RESOURCE_MODULE),
    );
    expect(sem).toEqual([]);
  });
});
