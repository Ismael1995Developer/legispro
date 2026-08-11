/**
 * Exportação Excel da Rentabilidade (Épico 36) — planilha simples e direta
 * (mesmo padrão de `src/lib/dados/reports.ts`), não o motor de
 * import/export em massa (`EntityAdapter`): aqui as linhas já são
 * agregados calculados, não registros 1:1 de uma entidade.
 */
import ExcelJS from "exceljs";
import { workbookToBuffer } from "@/lib/dados/workbook";
import { marketingChannelLabel } from "@/lib/marketing/channels";
import { AREA_LABELS } from "@/lib/processos/labels";
import { formatCnj } from "@/lib/processos/cnj";
import type {
  ChannelPerformanceRow,
  ClientProfitabilityRow,
  ProcessProfitabilityRow,
} from "./types";

const HEADER_FILL = "FF8B0000";
const HEADER_FONT = "FFFFFFFF";

function styleHeader(sheet: ExcelJS.Worksheet) {
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: HEADER_FONT } };
  header.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: HEADER_FILL },
  };
  header.alignment = { vertical: "middle" };
}

export async function buildClientProfitabilityWorkbook(
  rows: ClientProfitabilityRow[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sistema Karine Paulino — Rentabilidade";
  workbook.created = new Date();
  const sheet = workbook.addWorksheet("Clientes");
  sheet.columns = [
    { header: "Cliente", key: "clientName", width: 30 },
    { header: "Contratos", key: "contracts", width: 12 },
    { header: "Processos", key: "processes", width: 12 },
    { header: "Receita", key: "receita", width: 16 },
    { header: "Honorários", key: "honorarios", width: 16 },
    { header: "Sucumbência", key: "sucumbencia", width: 16 },
    { header: "Despesas", key: "despesas", width: 16 },
    { header: "Resultado", key: "resultado", width: 16 },
    { header: "Ticket médio", key: "ticketMedio", width: 16 },
    { header: "LTVA", key: "ltva", width: 16 },
    { header: "Origem", key: "origem", width: 18 },
  ];
  styleHeader(sheet);
  for (const row of rows) {
    sheet.addRow({
      clientName: row.clientName,
      contracts: row.contracts,
      processes: row.processes,
      receita: row.receita,
      honorarios: row.honorarios,
      sucumbencia: row.sucumbencia,
      despesas: row.despesas,
      resultado: row.resultado,
      ticketMedio: row.ticketMedio ?? "",
      ltva: row.ltva,
      origem: row.origem ? marketingChannelLabel(row.origem) : "",
    });
  }
  return workbookToBuffer(workbook);
}

export async function buildProcessProfitabilityWorkbook(
  rows: ProcessProfitabilityRow[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sistema Karine Paulino — Rentabilidade";
  workbook.created = new Date();
  const sheet = workbook.addWorksheet("Processos");
  sheet.columns = [
    { header: "Processo", key: "processNumber", width: 26 },
    { header: "Cliente", key: "clientName", width: 28 },
    { header: "Receita", key: "receita", width: 16 },
    { header: "Honorários", key: "honorarios", width: 16 },
    { header: "Sucumbência", key: "sucumbencia", width: 16 },
    { header: "Despesas", key: "despesas", width: 16 },
    { header: "Resultado", key: "resultado", width: 16 },
  ];
  styleHeader(sheet);
  for (const row of rows) {
    sheet.addRow({
      processNumber: row.processNumber
        ? formatCnj(row.processNumber)
        : "Aguardando protocolo",
      clientName: `${row.clientName} — ${AREA_LABELS[row.area] ?? row.area}`,
      receita: row.receita,
      honorarios: row.honorarios,
      sucumbencia: row.sucumbencia,
      despesas: row.despesas,
      resultado: row.resultado,
    });
  }
  return workbookToBuffer(workbook);
}

export async function buildMarketingPerformanceWorkbook(
  rows: ChannelPerformanceRow[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sistema Karine Paulino — Rentabilidade";
  workbook.created = new Date();
  const sheet = workbook.addWorksheet("Marketing");
  sheet.columns = [
    { header: "Canal", key: "channel", width: 20 },
    { header: "Investimento", key: "investimento", width: 16 },
    { header: "Leads", key: "leads", width: 10 },
    { header: "CPL", key: "cpl", width: 14 },
    { header: "Clientes", key: "clientes", width: 12 },
    { header: "CAC", key: "cac", width: 14 },
    { header: "Receita", key: "receita", width: 16 },
    { header: "ROAS", key: "roas", width: 12 },
  ];
  styleHeader(sheet);
  for (const row of rows) {
    sheet.addRow({
      channel: marketingChannelLabel(row.channel),
      investimento: row.investimento,
      leads: row.leads,
      cpl: row.cpl ?? "",
      clientes: row.clientes,
      cac: row.cac ?? "",
      receita: row.receita,
      roas: row.roas ?? "",
    });
  }
  return workbookToBuffer(workbook);
}
