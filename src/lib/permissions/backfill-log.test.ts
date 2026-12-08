import { describe, expect, it } from "vitest";
import { parseBackfillArgs, sanitizeForLog } from "./backfill-log";

describe("sanitizeForLog — nada de credencial no log do backfill", () => {
  it("esconde usuário e senha de URL de conexão", () => {
    const text = sanitizeForLog(
      "falhou em postgresql://usuario:s3nh4-ficticia@db.exemplo:5432/legispro",
    );
    expect(text).not.toContain("s3nh4-ficticia");
    expect(text).not.toContain("usuario");
    expect(text).toContain("postgresql://***@db.exemplo:5432/legispro");
  });

  it("esconde parâmetro password=", () => {
    expect(sanitizeForLog("host=x password=abc123 user=y")).toBe(
      "host=x password=*** user=y",
    );
  });

  it("mantém texto sem credencial", () => {
    expect(sanitizeForLog("Banco não local.")).toBe("Banco não local.");
  });
});

describe("parseBackfillArgs", () => {
  it("simulação por padrão", () => {
    expect(parseBackfillArgs([])).toEqual({
      apply: false,
      confirmed: undefined,
      tenantIds: undefined,
    });
  });

  it("lê --aplicar, --confirmar e --escritorio", () => {
    expect(
      parseBackfillArgs(["--aplicar", "--confirmar=banco", "--escritorio=a,b"]),
    ).toEqual({ apply: true, confirmed: "banco", tenantIds: ["a", "b"] });
  });

  it("recusa argumento desconhecido (ex.: erro de digitação em --aplicar)", () => {
    expect(() => parseBackfillArgs(["--aplica"])).toThrow(
      /Argumento desconhecido/,
    );
    expect(() => parseBackfillArgs(["--confirmar="])).toThrow();
  });
});
