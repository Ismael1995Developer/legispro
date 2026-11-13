import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Migration salva com BOM UTF-8 (editor/PowerShell) quebra no Postgres com
 * `syntax error at or near "\uFEFF"` — aconteceu com
 * 20261112181000_drop_superseded_workflow_indexes. Trava para não repetir.
 */
describe("migrations", () => {
  it("nenhum migration.sql começa com BOM", () => {
    const dir = join(process.cwd(), "prisma", "migrations");
    const withBom = readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(dir, entry.name, "migration.sql"))
      .filter((file) => {
        try {
          const head = readFileSync(file).subarray(0, 3);
          return head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf;
        } catch {
          return false;
        }
      });
    expect(withBom).toEqual([]);
  });
});
