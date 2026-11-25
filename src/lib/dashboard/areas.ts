import { AREA_LABELS } from "@/lib/processos/labels";

export interface AreaSlice {
  area: string;
  label: string;
  count: number;
}

/** Rótulo e ordem do gráfico de processos em andamento. */
export function labelAreaSlices(
  rows: { area: string; count: number }[],
): AreaSlice[] {
  return rows
    .filter((row) => row.count > 0 && row.area.trim() !== "")
    .map((row) => ({
      area: row.area,
      label: AREA_LABELS[row.area] ?? row.area,
      count: row.count,
    }))
    .sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label, "pt-BR"),
    );
}
