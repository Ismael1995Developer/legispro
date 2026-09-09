import { describe, it, expect, afterEach } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ORIGINAL_SECRET = process.env.JWT_SECRET;
const ORIGINAL_SECRET_FILE = process.env.JWT_SECRET_FILE;

describe("getJwtSecret — BUG-002 (sem fallback hardcoded)", () => {
  afterEach(() => {
    process.env.JWT_SECRET = ORIGINAL_SECRET;
    process.env.JWT_SECRET_FILE = ORIGINAL_SECRET_FILE;
  });

  it("devolve o valor da env quando presente", async () => {
    delete process.env.JWT_SECRET_FILE;
    process.env.JWT_SECRET = "segredo-de-teste-32-bytes-ou-mais";
    const { getJwtSecret } = await import("./jwt-secret");
    expect(getJwtSecret()).toBe("segredo-de-teste-32-bytes-ou-mais");
  });

  it("lança erro quando a env está ausente — nunca cai num valor hardcoded conhecido", async () => {
    delete process.env.JWT_SECRET;
    delete process.env.JWT_SECRET_FILE;
    const { getJwtSecret } = await import("./jwt-secret");
    expect(() => getJwtSecret()).toThrow(/JWT_SECRET/);
  });

  it("lança erro quando a env é string vazia", async () => {
    delete process.env.JWT_SECRET_FILE;
    process.env.JWT_SECRET = "";
    const { getJwtSecret } = await import("./jwt-secret");
    expect(() => getJwtSecret()).toThrow(/JWT_SECRET/);
  });
});

describe("getJwtSecret — Fase 1.3B (SECURITY-2): JWT_SECRET_FILE", () => {
  let tmpDir: string | undefined;

  afterEach(() => {
    process.env.JWT_SECRET = ORIGINAL_SECRET;
    process.env.JWT_SECRET_FILE = ORIGINAL_SECRET_FILE;
    if (tmpDir) rmSync(tmpDir, { recursive: true, force: true });
    tmpDir = undefined;
  });

  it("JWT_SECRET_FILE presente: lê o arquivo, tem prioridade sobre JWT_SECRET", async () => {
    tmpDir = mkdtempSync(join(tmpdir(), "legispro-jwt-"));
    const file = join(tmpDir, "jwt_secret");
    writeFileSync(file, "  segredo-do-arquivo  \n", "utf8");
    process.env.JWT_SECRET_FILE = file;
    process.env.JWT_SECRET = "segredo-inline-ignorado";

    const { getJwtSecret } = await import("./jwt-secret");
    expect(getJwtSecret()).toBe("segredo-do-arquivo");
  });

  it("JWT_SECRET_FILE aponta para caminho ilegível: HARD FAIL, nunca cai para JWT_SECRET", async () => {
    process.env.JWT_SECRET_FILE = "/caminho/que/nao/existe/jwt_secret";
    process.env.JWT_SECRET = "segredo-inline-nunca-usado";

    const { getJwtSecret } = await import("./jwt-secret");
    expect(() => getJwtSecret()).toThrow(/JWT_SECRET_FILE/);
  });
});
