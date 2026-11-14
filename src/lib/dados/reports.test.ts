import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { buildErrorReportWorkbook } from "./reports";

const adapter = {
  sheetName: "Acordos",
  columns: [
    { key: "id", header: "ID do sistema", valueType: "int" },
    { key: "title", header: "Título", valueType: "string" },
  ],
} as never;

async function read(buffer: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as never);
  return wb.worksheets[0];
}

describe("buildErrorReportWorkbook — Feature-031.4", () => {
  it("linha CRIADA para revisar sai com o ID do registro criado (reimportar atualiza, não duplica)", async () => {
    const sheet = await read(
      await buildErrorReportWorkbook(adapter, [
        {
          rowNumber: 3,
          status: "CREATED",
          entityId: 55,
          errorMessage: "Revisar: valor acima do esperado",
          rawData: { title: "Acordo A" },
        },
      ] as never),
    );

    const row = sheet.getRow(2);
    expect(row.getCell(2).value).toBe(55); // ID do sistema
    expect(row.getCell(3).value).toBe("Acordo A");
  });

  it("linha com ERRO continua sem ID (nada foi criado)", async () => {
    const sheet = await read(
      await buildErrorReportWorkbook(adapter, [
        {
          rowNumber: 4,
          status: "ERROR",
          entityId: null,
          errorMessage: "Título obrigatório",
          rawData: { title: "" },
        },
      ] as never),
    );

    expect(sheet.getRow(2).getCell(2).value).toBeNull();
  });
});
