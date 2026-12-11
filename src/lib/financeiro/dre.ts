/**
 * DRE gerencial (regime de caixa, data do pagamento) — função pura sobre as
 * MESMAS linhas que a Visão geral já lê para o realizado. Fórmulas:
 * docs/legispro/FINANCIAL_METRICS_CATALOG.md §12.
 *
 * Gerencial, não contábil: impostos entram pelo que foi PAGO no período.
 * Identidade garantida (e testada):
 *   lucro gerencial + entradas fora do resultado − saídas fora do resultado
 *   = resultado de caixa do período (o card "Resultado do mês").
 */
import {
  ENTRY_NATURE_LABELS,
  NATURE_BUCKET,
  type EntryNature,
  type NatureBucket,
} from "./nature";
import { fromCents, type Cents } from "./overview";

export interface DreRevenueRow {
  day: string;
  nature: EntryNature;
  /** Receita do escritório recebida, antes dos parceiros (sem a parte do
   * cliente). */
  grossCents: Cents;
  partnerCents: Cents;
}

export interface DreExpenseRow {
  day: string;
  nature: EntryNature;
  cents: Cents;
}

export type DreLineKey =
  | "honorarios"
  | "parceiros"
  | "outras_receitas"
  | "receitas_financeiras"
  | "receita_propria"
  | "despesas_operacionais"
  | "repasses_fixos"
  | "pro_labore"
  | "resultado_operacional"
  | "impostos"
  | "lucro_gerencial";

export interface DreDrill {
  type: "receita" | "despesa";
  natures: EntryNature[];
}

export interface DreLine {
  key: DreLineKey;
  label: string;
  /** `add`/`subtract`: item da conta (valor sempre positivo, o sinal é o
   * papel na conta); `subtotal`: resultado com sinal. */
  role: "add" | "subtract" | "subtotal";
  amount: number;
  previous: number | null;
  drill: DreDrill | null;
}

export interface DreOutsideItem {
  nature: EntryNature;
  label: string;
  direction: "entrada" | "saida";
  amount: number;
  drill: DreDrill;
}

export interface FinanceDre {
  basis: "paidAt";
  lines: DreLine[];
  /** Lucro gerencial ÷ receita própria, em %; `null` sem receita própria. */
  margin: number | null;
  /** Movimentos de caixa que não são receita nem despesa (sócios, valores
   * do cliente, transferências). */
  outsideResult: DreOutsideItem[];
  /** = lucro + entradas fora − saídas fora = realizado.result. */
  cashResult: number;
  yearToDate: {
    from: string;
    to: string;
    ownRevenue: number;
    managementProfit: number;
  };
}

type Range = { from: string; to: string };
const inRange = (day: string, r: Range) => day >= r.from && day <= r.to;

const REVENUE_BUCKETS: NatureBucket[] = ["revenue", "financial_revenue"];
const OPERATING: EntryNature[] = [
  "despesa_operacional",
  "marketing",
  "pagamento_advogado_contratado",
  "reembolso",
];
const PRO_LABORE: EntryNature[] = ["pro_labore", "encargo_patronal"];

function isRevenueNature(nature: EntryNature): boolean {
  return REVENUE_BUCKETS.includes(NATURE_BUCKET[nature]);
}

function isResultExpense(nature: EntryNature): boolean {
  const bucket = NATURE_BUCKET[nature];
  return (
    bucket !== "cash_only" &&
    bucket !== "distribution" &&
    bucket !== "third_party"
  );
}

interface Sums {
  honorarios: Cents;
  parceiros: Cents;
  outras: Cents;
  financeiras: Cents;
  operacionais: Cents;
  repasses: Cents;
  proLabore: Cents;
  impostos: Cents;
  outsideIn: Map<EntryNature, Cents>;
  outsideOut: Map<EntryNature, Cents>;
}

function sum(
  revenue: DreRevenueRow[],
  expenses: DreExpenseRow[],
  range: Range,
): Sums {
  const s: Sums = {
    honorarios: 0,
    parceiros: 0,
    outras: 0,
    financeiras: 0,
    operacionais: 0,
    repasses: 0,
    proLabore: 0,
    impostos: 0,
    outsideIn: new Map(),
    outsideOut: new Map(),
  };
  for (const row of revenue) {
    if (!inRange(row.day, range)) continue;
    if (!isRevenueNature(row.nature)) {
      const net = row.grossCents - row.partnerCents;
      s.outsideIn.set(row.nature, (s.outsideIn.get(row.nature) ?? 0) + net);
      continue;
    }
    s.parceiros += row.partnerCents;
    if (row.nature === "receita_honorario") s.honorarios += row.grossCents;
    else if (row.nature === "receita_financeira")
      s.financeiras += row.grossCents;
    else s.outras += row.grossCents;
  }
  for (const row of expenses) {
    if (!inRange(row.day, range)) continue;
    if (!isResultExpense(row.nature)) {
      s.outsideOut.set(
        row.nature,
        (s.outsideOut.get(row.nature) ?? 0) + row.cents,
      );
    } else if (row.nature === "imposto") s.impostos += row.cents;
    else if (PRO_LABORE.includes(row.nature)) s.proLabore += row.cents;
    else if (row.nature === "repasse_parceiro") s.repasses += row.cents;
    else s.operacionais += row.cents;
  }
  return s;
}

function totals(s: Sums) {
  const receitaPropria = s.honorarios - s.parceiros + s.outras + s.financeiras;
  const resultadoOperacional =
    receitaPropria - s.operacionais - s.repasses - s.proLabore;
  const lucro = resultadoOperacional - s.impostos;
  return { receitaPropria, resultadoOperacional, lucro };
}

export function buildDre(input: {
  revenue: DreRevenueRow[];
  expenses: DreExpenseRow[];
  period: Range;
  previous: Range | null;
}): FinanceDre {
  const { revenue, expenses, period, previous } = input;
  const cur = sum(revenue, expenses, period);
  const prev = previous ? sum(revenue, expenses, previous) : null;
  const t = totals(cur);
  const pt = prev ? totals(prev) : null;
  const ytdRange = { from: `${period.to.slice(0, 4)}-01-01`, to: period.to };
  const ytd = totals(sum(revenue, expenses, ytdRange));

  const line = (
    key: DreLineKey,
    label: string,
    role: DreLine["role"],
    pick: (s: Sums, tt: ReturnType<typeof totals>) => Cents,
    drill: DreDrill | null,
  ): DreLine => ({
    key,
    label,
    role,
    amount: fromCents(pick(cur, t)),
    previous: prev && pt ? fromCents(pick(prev, pt)) : null,
    drill,
  });

  const lines: DreLine[] = [
    line(
      "honorarios",
      "Honorários recebidos (bruto)",
      "add",
      (s) => s.honorarios,
      {
        type: "receita",
        natures: ["receita_honorario"],
      },
    ),
    line(
      "parceiros",
      "Parte dos parceiros (percentual)",
      "subtract",
      (s) => s.parceiros,
      {
        type: "receita",
        natures: ["receita_honorario"],
      },
    ),
    line("outras_receitas", "Outras receitas", "add", (s) => s.outras, {
      type: "receita",
      natures: ["receita_outros"],
    }),
    line(
      "receitas_financeiras",
      "Juros, multa e correção recebidos",
      "add",
      (s) => s.financeiras,
      { type: "receita", natures: ["receita_financeira"] },
    ),
    line(
      "receita_propria",
      "Receita própria",
      "subtotal",
      (_, tt) => tt.receitaPropria,
      null,
    ),
    line(
      "despesas_operacionais",
      "Despesas operacionais",
      "subtract",
      (s) => s.operacionais,
      { type: "despesa", natures: OPERATING },
    ),
    // Sem drill: a lista por natureza traria também os repasses percentuais,
    // que já saíram na linha "Parte dos parceiros".
    line(
      "repasses_fixos",
      "Repasses de participação fixa",
      "subtract",
      (s) => s.repasses,
      null,
    ),
    line(
      "pro_labore",
      "Pró-labore e encargos",
      "subtract",
      (s) => s.proLabore,
      {
        type: "despesa",
        natures: PRO_LABORE,
      },
    ),
    line(
      "resultado_operacional",
      "Resultado operacional",
      "subtotal",
      (_, tt) => tt.resultadoOperacional,
      null,
    ),
    line("impostos", "Impostos pagos", "subtract", (s) => s.impostos, {
      type: "despesa",
      natures: ["imposto"],
    }),
    line(
      "lucro_gerencial",
      "Lucro gerencial (não contábil)",
      "subtotal",
      (_, tt) => tt.lucro,
      null,
    ),
  ];

  const outsideResult: DreOutsideItem[] = [
    ...[...cur.outsideIn].map(([nature, cents]) => ({
      nature,
      label: ENTRY_NATURE_LABELS[nature],
      direction: "entrada" as const,
      amount: fromCents(cents),
      drill: { type: "receita" as const, natures: [nature] },
    })),
    ...[...cur.outsideOut].map(([nature, cents]) => ({
      nature,
      label: ENTRY_NATURE_LABELS[nature],
      direction: "saida" as const,
      amount: fromCents(cents),
      drill: { type: "despesa" as const, natures: [nature] },
    })),
  ].sort((a, b) => b.amount - a.amount);

  const inCents = [...cur.outsideIn.values()].reduce((a, b) => a + b, 0);
  const outCents = [...cur.outsideOut.values()].reduce((a, b) => a + b, 0);

  return {
    basis: "paidAt",
    lines,
    margin:
      t.receitaPropria > 0
        ? Math.round((t.lucro / t.receitaPropria) * 1000) / 10
        : null,
    outsideResult,
    cashResult: fromCents(t.lucro + inCents - outCents),
    yearToDate: {
      ...ytdRange,
      ownRevenue: fromCents(ytd.receitaPropria),
      managementProfit: fromCents(ytd.lucro),
    },
  };
}
