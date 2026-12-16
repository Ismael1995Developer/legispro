import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { assertEntityModule, assertFullBaseModules } from "./route-helpers";

const essencial = { modules: new Set(["essencial"] as const) };
const comProcessos = {
  modules: new Set(["essencial", "processos"] as const),
};

describe("importação e exportação respeitam o plano", () => {
  it("Essencial importa clientes, mas não processos nem acordos", () => {
    expect(() => assertEntityModule(essencial, "Client")).not.toThrow();
    expect(() => assertEntityModule(essencial, "Process")).toThrow(/Processos/);
    expect(() => assertEntityModule(essencial, "Agreement")).toThrow(
      /Processos/,
    );
  });

  it("com o módulo de Processos, as três entidades passam", () => {
    expect(() => assertFullBaseModules(comProcessos)).not.toThrow();
  });

  it("importação completa exige o módulo de Processos", () => {
    expect(() => assertFullBaseModules(essencial)).toThrow(/Processos/);
  });

  it("escritório sem plano gravado segue a regra antiga (tudo)", () => {
    expect(() => assertFullBaseModules({ modules: null })).not.toThrow();
  });
});
