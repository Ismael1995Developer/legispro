/**
 * SEC-023 — o servidor de dev escuta só nesta máquina, salvo pedido explícito.
 */
import { describe, expect, it } from "vitest";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { resolveDevHost } = require("./dev-host.js") as {
  resolveDevHost: (env: Record<string, string | undefined>) => {
    host: string;
    exposed: boolean;
  };
};

describe("resolveDevHost — SEC-023", () => {
  it("padrão: só 127.0.0.1 (não expõe na rede)", () => {
    expect(resolveDevHost({})).toEqual({ host: "127.0.0.1", exposed: false });
    expect(resolveDevHost({ LEGISPRO_DEV_HOST: "  " })).toEqual({
      host: "127.0.0.1",
      exposed: false,
    });
  });

  it("rede local só com LEGISPRO_DEV_HOST explícito, marcada como exposta", () => {
    expect(resolveDevHost({ LEGISPRO_DEV_HOST: "0.0.0.0" })).toEqual({
      host: "0.0.0.0",
      exposed: true,
    });
    expect(resolveDevHost({ LEGISPRO_DEV_HOST: "localhost" }).exposed).toBe(
      false,
    );
  });

  it("recusa valor que poderia injetar comando no shell do spawn", () => {
    for (const bad of [
      "0.0.0.0; rm -rf /",
      "0.0.0.0 && calc",
      "$(whoami)",
      "`id`",
      "host|x",
      '"a"',
    ]) {
      expect(() => resolveDevHost({ LEGISPRO_DEV_HOST: bad })).toThrow(
        /inválido/,
      );
    }
  });
});
