import { describe, expect, it } from "vitest";
import { CATEGORY_NATURE, ENTRY_NATURES, resolveEntryNature } from "./nature";
import { natureWhere } from "./nature-where";

type Row = {
  id: number;
  type: string;
  nature: string | null;
  category: string | null;
  partnerLawyerId: number | null;
  partnerPayoutInstallmentId: number | null;
};

/** Avaliador mínimo do subconjunto de `where` que `natureWhere` gera. */
function matches(row: Row, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([key, cond]) => {
    if (key === "OR")
      return (cond as Record<string, unknown>[]).some((w) => matches(row, w));
    const value = row[key as keyof Row];
    if (cond === null) return value === null;
    if (typeof cond !== "object") return value === cond;
    const c = cond as { in?: unknown[]; notIn?: unknown[]; not?: unknown };
    if (c.in) return value !== null && c.in.includes(value);
    if (c.notIn) return value !== null && !c.notIn.includes(value);
    if ("not" in c) return c.not === null ? value !== null : value !== c.not;
    throw new Error(`condição não suportada: ${key}`);
  });
}

const categories = [null, "outros", ...Object.keys(CATEGORY_NATURE)];
const rows: Row[] = [];
let id = 1;
for (const type of ["receita", "despesa"])
  for (const nature of [null, ...ENTRY_NATURES])
    for (const category of categories)
      for (const partner of [null, 7])
        rows.push({
          id: id++,
          type,
          nature,
          category,
          partnerLawyerId: partner,
          partnerPayoutInstallmentId: null,
        });

describe("natureWhere ≡ resolveEntryNature", () => {
  it.each(ENTRY_NATURES)(
    "%s seleciona exatamente as linhas dessa natureza",
    (nature) => {
      const where = natureWhere([nature]) as Record<string, unknown>;
      // Natureza gravada incompatível com o tipo é bloqueada na escrita
      // (validação + CHECK); fica fora da equivalência.
      const valid = rows.filter(
        (r) => r.nature === null || resolveEntryNature(r) === r.nature,
      );
      const expected = valid
        .filter((r) => resolveEntryNature(r) === nature)
        .map((r) => r.id);
      const actual = valid.filter((r) => matches(r, where)).map((r) => r.id);
      expect(actual).toEqual(expected);
    },
  );

  it("recorta pelo tipo quando informado", () => {
    const where = natureWhere(["transferencia"], "receita") as Record<
      string,
      unknown
    >;
    expect(
      rows.filter((r) => matches(r, where)).every((r) => r.type === "receita"),
    ).toBe(true);
  });

  it("sem natureza compatível não devolve nada", () => {
    expect(natureWhere(["pro_labore"], "receita")).toEqual({ id: -1 });
  });
});
