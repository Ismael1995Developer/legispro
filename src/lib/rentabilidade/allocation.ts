/**
 * Rentabilidade por corte (Fase 8) — pura, em centavos.
 *
 * Margem DIRETA = receita própria − custos vinculados (ao cliente ou ao
 * processo). Repasse a parceiro já sai da receita (`splitOfficeRevenue`),
 * então não volta como custo.
 *
 * "Após rateio" é OPCIONAL e só redistribui o que existe: o pool são as
 * despesas do resultado sem vínculo nenhum (nem cliente, nem processo) e o
 * critério é a participação de cada linha na receita própria TOTAL do
 * escritório no período — a receita sem vínculo também recebe sua parte,
 * para o pool não cair inteiro nas linhas vinculadas. Nada é inventado: sem
 * receita no período, o pool fica sem rateio.
 */
import {
  NATURE_BUCKET,
  type EntryNature,
  type NatureBucket,
} from "@/lib/financeiro/nature";

export const BREAKDOWN_DIMENSIONS = [
  "cliente",
  "processo",
  "contrato",
  "area",
  "responsavel",
  "tipo_servico",
] as const;
export type BreakdownDimension = (typeof BREAKDOWN_DIMENSIONS)[number];

export const BREAKDOWN_DIMENSION_LABELS: Record<BreakdownDimension, string> = {
  cliente: "Cliente",
  processo: "Processo",
  contrato: "Contrato",
  area: "Área",
  responsavel: "Responsável",
  tipo_servico: "Tipo de serviço",
};

export const SERVICE_TYPE_LABELS = {
  contencioso: "Contencioso (com processo)",
  consultivo: "Consultivo e avulso (sem processo)",
} as const;

/** Linha sem vínculo: receita ou custo sem cliente e sem processo. */
export const UNLINKED_KEY = "__sem_vinculo__";

export interface AttributedEntry {
  kind: "revenue" | "cost";
  cents: number;
  /** Chave do corte; `UNLINKED_KEY` quando não há cliente nem processo. */
  key: string;
  label: string;
  nature: EntryNature;
}

export interface BreakdownRow {
  key: string;
  label: string;
  revenue: number;
  directCost: number;
  directMargin: number;
  /** % sobre a receita; null sem receita. */
  directMarginPercent: number | null;
  /** Parte do pool (só com rateio). */
  allocated: number | null;
  resultAfterAllocation: number | null;
  /** Participação na receita total usada no rateio (fração). */
  revenueShare: number | null;
}

export interface AllocationInfo {
  criterion: "receita";
  /** Receita própria total do escritório no período (base do rateio). */
  basis: number;
  pool: number;
  poolByBucket: Partial<Record<NatureBucket, number>>;
  /** Pool sem rateio (sem receita no período). */
  unallocated: number;
}

export interface Breakdown {
  rows: BreakdownRow[];
  totals: { revenue: number; directCost: number; directMargin: number };
  allocation: AllocationInfo | null;
}

/** Custo do resultado que pode ser direto ou ir ao pool. Repasse a parceiro
 * fica fora (já deduzido da receita); distribuição, caixa e terceiros nunca
 * chegam aqui (filtrados antes). */
export function isResultCost(nature: EntryNature): boolean {
  const bucket = NATURE_BUCKET[nature];
  return (
    bucket === "operating_expense" ||
    bucket === "tax" ||
    bucket === "pro_labore"
  );
}

const reais = (cents: number) => cents / 100;

export function buildBreakdown(
  entries: readonly AttributedEntry[],
  options: {
    /** Pool e base do escritório inteiro (sem os filtros da tela). */
    allocation?: {
      pool: readonly AttributedEntry[];
      basisCents: number;
    } | null;
  } = {},
): Breakdown {
  const rows = new Map<
    string,
    { label: string; revenue: number; cost: number }
  >();
  for (const e of entries) {
    if (e.kind === "cost" && e.key === UNLINKED_KEY) continue;
    const row = rows.get(e.key) ?? { label: e.label, revenue: 0, cost: 0 };
    if (e.kind === "revenue") row.revenue += e.cents;
    else row.cost += e.cents;
    rows.set(e.key, row);
  }

  let allocation: AllocationInfo | null = null;
  let poolCents = 0;
  let basisCents = 0;
  if (options.allocation) {
    basisCents = Math.max(0, options.allocation.basisCents);
    const byBucket: Partial<Record<NatureBucket, number>> = {};
    for (const p of options.allocation.pool) {
      poolCents += p.cents;
      const bucket = NATURE_BUCKET[p.nature];
      byBucket[bucket] = (byBucket[bucket] ?? 0) + reais(p.cents);
    }
    allocation = {
      criterion: "receita",
      basis: reais(basisCents),
      pool: reais(poolCents),
      poolByBucket: byBucket,
      unallocated: basisCents > 0 ? 0 : reais(poolCents),
    };
  }

  const out: BreakdownRow[] = [...rows.entries()].map(([key, r]) => {
    const margin = r.revenue - r.cost;
    const share = allocation && basisCents > 0 ? r.revenue / basisCents : null;
    const allocated = allocation
      ? share == null
        ? 0
        : Math.round(poolCents * share)
      : null;
    return {
      key,
      label: r.label,
      revenue: reais(r.revenue),
      directCost: reais(r.cost),
      directMargin: reais(margin),
      directMarginPercent: r.revenue > 0 ? (margin / r.revenue) * 100 : null,
      allocated: allocated == null ? null : reais(allocated),
      resultAfterAllocation:
        allocated == null ? null : reais(margin - allocated),
      revenueShare: share,
    };
  });
  out.sort(
    (a, b) =>
      b.directMargin - a.directMargin ||
      a.label.localeCompare(b.label, "pt-BR"),
  );

  const totals = out.reduce(
    (t, r) => ({
      revenue: t.revenue + r.revenue,
      directCost: t.directCost + r.directCost,
      directMargin: t.directMargin + r.directMargin,
    }),
    { revenue: 0, directCost: 0, directMargin: 0 },
  );
  return { rows: out, totals, allocation };
}

export interface DimensionContext {
  clientId: number | null;
  clientName: string | null;
  processId: number | null;
  processLabel: string | null;
  contractId: number | null;
  area: string | null;
  responsibleId: number | null;
  responsibleName: string | null;
}

/** Chave e rótulo do lançamento no corte. Sem cliente e sem processo:
 * `UNLINKED_KEY`. Vinculado sem o atributo do corte: linha "sem …". */
export function dimensionKey(
  dimension: BreakdownDimension,
  ctx: DimensionContext,
): { key: string; label: string } {
  if (ctx.clientId == null && ctx.processId == null)
    return { key: UNLINKED_KEY, label: "Sem vínculo" };
  switch (dimension) {
    case "cliente":
      return ctx.clientId == null
        ? { key: "sem_cliente", label: "Sem cliente" }
        : {
            key: `c${ctx.clientId}`,
            label: ctx.clientName ?? `Cliente #${ctx.clientId}`,
          };
    case "processo":
      return ctx.processId == null
        ? { key: "sem_processo", label: "Sem processo" }
        : {
            key: `p${ctx.processId}`,
            label: ctx.processLabel ?? `Processo #${ctx.processId}`,
          };
    case "contrato":
      return ctx.contractId == null
        ? { key: "sem_contrato", label: "Sem contrato" }
        : { key: `k${ctx.contractId}`, label: `Contrato #${ctx.contractId}` };
    case "area":
      return ctx.area
        ? { key: `a:${ctx.area}`, label: ctx.area }
        : { key: "sem_area", label: "Sem processo (sem área)" };
    case "responsavel":
      return ctx.responsibleId == null
        ? { key: "sem_responsavel", label: "Sem responsável" }
        : {
            key: `r${ctx.responsibleId}`,
            label: ctx.responsibleName ?? `Usuário #${ctx.responsibleId}`,
          };
    case "tipo_servico":
      return ctx.processId != null
        ? { key: "contencioso", label: SERVICE_TYPE_LABELS.contencioso }
        : { key: "consultivo", label: SERVICE_TYPE_LABELS.consultivo };
  }
}
