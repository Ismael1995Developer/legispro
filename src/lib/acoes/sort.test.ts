import { describe, expect, it } from "vitest";
import { compareByPriority, legalActionOrderBy } from "./sort";

describe("legalActionOrderBy", () => {
  it("coloca ações sem prazo por último nos dois sentidos", () => {
    expect(legalActionOrderBy("due_asc")[0]).toEqual({
      dueDate: { sort: "asc", nulls: "last" },
    });
    expect(legalActionOrderBy("due_desc")[0]).toEqual({
      dueDate: { sort: "desc", nulls: "last" },
    });
  });

  it("ordena o cliente antes do título", () => {
    expect(legalActionOrderBy("alpha_client").slice(0, 2)).toEqual([
      { client: { name: "asc" } },
      { title: "asc" },
    ]);
  });
});

describe("compareByPriority", () => {
  const row = (id: number, priority: string, dueDate: string | null) => ({
    id,
    priority,
    dueDate: dueDate ? new Date(dueDate) : null,
  });

  it("coloca urgente na frente e, no empate, o prazo mais próximo", () => {
    const rows = [
      row(1, "baixa", "2026-01-01"),
      row(2, "urgente", "2026-12-01"),
      row(3, "alta", "2026-02-01"),
      row(4, "urgente", "2026-03-01"),
      row(5, "urgente", null),
    ];
    rows.sort(compareByPriority);
    expect(rows.map((item) => item.id)).toEqual([4, 2, 5, 3, 1]);
  });
});
