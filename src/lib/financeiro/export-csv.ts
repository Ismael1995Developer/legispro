/**
 * CSV dos lançamentos (mesmos filtros da tela). Formato do Excel brasileiro:
 * separador `;`, vírgula decimal, datas DD/MM/AAAA e BOM UTF-8. Célula que
 * começa com = + - @ (ou tab/CR) ganha apóstrofo: nunca vira fórmula.
 */
import { formatDateBR } from "@/lib/datas";
import {
  CATEGORY_LABELS,
  ENTRY_STATUS_META,
  PAYMENT_METHOD_LABELS,
} from "./labels";
import { ENTRY_NATURE_LABELS } from "./nature";
import type { EntryDTO } from "./types";

export const EXPORT_MAX_ROWS = 20000;

const COLUMNS: {
  header: string;
  value: (e: EntryDTO) => string | number | null;
}[] = [
  { header: "ID", value: (e) => e.id },
  {
    header: "Tipo",
    value: (e) => (e.type === "receita" ? "Receita" : "Despesa"),
  },
  { header: "Natureza", value: (e) => ENTRY_NATURE_LABELS[e.effectiveNature] },
  { header: "Descrição", value: (e) => e.description },
  { header: "Cliente", value: (e) => e.clientName ?? null },
  { header: "Processo", value: (e) => e.processNumber ?? null },
  {
    header: "Categoria",
    value: (e) =>
      e.category ? (CATEGORY_LABELS[e.category] ?? e.category) : null,
  },
  { header: "Vencimento", value: (e) => formatDateBR(e.dueDate) },
  { header: "Competência", value: (e) => e.competenceMonth },
  {
    header: "Valor original",
    value: (e) => money(e.originalAmount ?? e.amount),
  },
  { header: "Valor devido", value: (e) => money(e.amount) },
  {
    header: "Liquidado",
    value: (e) => money(e.paidAmount ?? (e.paidAt ? e.amount : 0)),
  },
  { header: "Saldo", value: (e) => money(e.remainingAmount) },
  {
    header: "Status",
    value: (e) => ENTRY_STATUS_META[e.status]?.label ?? e.status,
  },
  {
    header: "Pago em",
    value: (e) => (e.paidAt ? formatDateBR(e.paidAt) : null),
  },
  {
    header: "Forma de pagamento",
    value: (e) =>
      e.paymentMethod
        ? (PAYMENT_METHOD_LABELS[e.paymentMethod] ?? e.paymentMethod)
        : null,
  },
];

function money(value: number): string {
  return value.toFixed(2).replace(".", ",");
}

export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function entriesToCsv(entries: readonly EntryDTO[]): string {
  const lines = [COLUMNS.map((c) => csvCell(c.header)).join(";")];
  for (const entry of entries) {
    lines.push(COLUMNS.map((c) => csvCell(c.value(entry))).join(";"));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
