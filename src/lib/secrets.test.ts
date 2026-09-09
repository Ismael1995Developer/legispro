import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readSecretFromFileOrEnv } from "./secrets";

describe("readSecretFromFileOrEnv — Fase 1.3B (SECURITY-2)", () => {
  let tmpDir: string | undefined;

  afterEach(() => {
    if (tmpDir) rmSync(tmpDir, { recursive: true, force: true });
    tmpDir = undefined;
  });

  it("fileVar presente: lê o arquivo (trim), ignora valueVar mesmo se definida", () => {
    tmpDir = mkdtempSync(join(tmpdir(), "legispro-secret-"));
    const file = join(tmpDir, "secret");
    writeFileSync(file, "  valor-do-arquivo  \n", "utf8");

    const result = readSecretFromFileOrEnv({
      fileVar: "FOO_FILE",
      valueVar: "FOO",
      env: { FOO_FILE: file, FOO: "valor-inline-ignorado" },
    });

    expect(result).toBe("valor-do-arquivo");
  });

  it("fileVar aponta para caminho inexistente: HARD FAIL (nunca cai para valueVar)", () => {
    expect(() =>
      readSecretFromFileOrEnv({
        fileVar: "FOO_FILE",
        valueVar: "FOO",
        env: {
          FOO_FILE: "/caminho/que/nao/existe",
          FOO: "valor-inline-nunca-usado",
        },
      }),
    ).toThrow(/FOO_FILE/);
  });

  it("sem fileVar: usa valueVar (fallback direto)", () => {
    const result = readSecretFromFileOrEnv({
      fileVar: "FOO_FILE",
      valueVar: "FOO",
      env: { FOO: "valor-inline" },
    });
    expect(result).toBe("valor-inline");
  });

  it("nenhuma das duas definida: undefined (chamador decide o erro)", () => {
    const result = readSecretFromFileOrEnv({
      fileVar: "FOO_FILE",
      valueVar: "FOO",
      env: {},
    });
    expect(result).toBeUndefined();
  });

  it("default env é process.env quando omitido", () => {
    process.env.LEGISPRO_TEST_SECRET_XYZ = "valor-do-process-env";
    try {
      const result = readSecretFromFileOrEnv({
        fileVar: "LEGISPRO_TEST_SECRET_XYZ_FILE",
        valueVar: "LEGISPRO_TEST_SECRET_XYZ",
      });
      expect(result).toBe("valor-do-process-env");
    } finally {
      delete process.env.LEGISPRO_TEST_SECRET_XYZ;
    }
  });
});
