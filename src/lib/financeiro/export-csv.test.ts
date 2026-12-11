import { describe, expect, it } from "vitest";
import { csvCell, entriesToCsv } from "./export-csv";
import type { EntryDTO } from "./types";

const entry = {
  id: 7,
  type: "receita",
  effectiveNature: "receita_honorario",
  description: 'Honorários; parcela "1"',
  clientName: '=HYPERLINK("x")',
  processNumber: null,
  category: "honorarios",
  dueDate: "2027-01-10",
  competenceMonth: null,
  originalAmount: 1000,
  amount: 800,
  paidAmount: 300.5,
  paidAt: "2027-01-12",
  remainingAmount: 499.5,
  status: "parcial",
  paymentMethod: "pix",
} as unknown as EntryDTO;

describe("csvCell", () => {
  it("neutraliza fórmula e escapa separador e aspas", () => {
    expect(csvCell("=1+1")).toBe("'=1+1");
    expect(csvCell("-5")).toBe("'-5");
    expect(csvCell("@x")).toBe("'@x");
    expect(csvCell('a;"b"')).toBe('"a;""b"""');
    expect(csvCell(null)).toBe("");
    expect(csvCell(12)).toBe("12");
  });
});

describe("entriesToCsv", () => {
  it("BOM, cabeçalho, vírgula decimal, datas BR e original/devido/liquidado/saldo", () => {
    const csv = entriesToCsv([entry]);
    expect(csv.startsWith("\uFEFFID;Tipo;Natureza;")).toBe(true);
    const [, row] = csv.slice(1).trim().split("\r\n");
    const cells = row!.split(";");
    expect(row).toContain('"Honorários; parcela ""1"""');
    expect(row).toContain("'=HYPERLINK");
    expect(row).toContain("10/01/2027");
    expect(row).toContain("1000,00;800,00;300,50;499,50");
    expect(cells.length).toBeGreaterThan(15);
  });

  it("baixa antiga integral (paidAmount nulo) conta como liquidado inteiro", () => {
    const csv = entriesToCsv([
      {
        ...entry,
        description: "x",
        clientName: null,
        originalAmount: null,
        amount: 200,
        paidAmount: null,
        remainingAmount: 0,
        status: "pago",
      } as EntryDTO,
    ]);
    expect(csv).toContain("200,00;200,00;200,00;0,00");
  });
});
