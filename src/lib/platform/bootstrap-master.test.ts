import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readMasterPassword } from "./bootstrap-master";

describe("readMasterPassword — Fase 1.3A (DEPLOY-4): nunca um literal versionado", () => {
  let tmpDir: string | undefined;

  afterEach(() => {
    if (tmpDir) rmSync(tmpDir, { recursive: true, force: true });
    tmpDir = undefined;
  });

  it("PLATFORM_MASTER_PASSWORD_FILE presente: lê e retorna o conteúdo (trim)", () => {
    tmpDir = mkdtempSync(join(tmpdir(), "legispro-master-pw-"));
    const file = join(tmpDir, "password");
    writeFileSync(file, "  senha-super-secreta-123  \n", "utf8");

    const result = readMasterPassword({
      PLATFORM_MASTER_PASSWORD_FILE: file,
    });

    expect(result).toBe("senha-super-secreta-123");
  });

  it("PLATFORM_MASTER_PASSWORD_FILE aponta para arquivo inexistente: falha (nunca cai silenciosamente para a env var inline)", () => {
    expect(() =>
      readMasterPassword({
        PLATFORM_MASTER_PASSWORD_FILE: "/caminho/que/nao/existe/senha.txt",
        PLATFORM_MASTER_PASSWORD: "outra-senha-inline",
      }),
    ).toThrow(/PLATFORM_MASTER_PASSWORD_FILE/);
  });

  it("sem PLATFORM_MASTER_PASSWORD_FILE, usa PLATFORM_MASTER_PASSWORD (fallback direto)", () => {
    const result = readMasterPassword({
      PLATFORM_MASTER_PASSWORD: "senha-inline-123",
    });
    expect(result).toBe("senha-inline-123");
  });

  it("nenhuma das duas definida: falha com mensagem clara", () => {
    expect(() => readMasterPassword({})).toThrow(
      /PLATFORM_MASTER_PASSWORD_FILE.*PLATFORM_MASTER_PASSWORD/,
    );
  });
});
