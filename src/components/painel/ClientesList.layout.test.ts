import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  join(process.cwd(), "src/components/painel/ClientesList.tsx"),
  "utf8",
);

describe("FQ-011 — ClientesList overflow local", () => {
  it("filtros usam grid/wrap e tabela tem scroll horizontal local", () => {
    expect(source).toContain("min-w-0");
    expect(source).toContain("overflow-x-auto");
    expect(source).toContain("overscroll-x-contain");
    expect(source).toContain("min-w-[40rem]");
    expect(source).toContain("overflow-visible");
  });
});
