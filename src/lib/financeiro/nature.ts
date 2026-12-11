/**
 * Natureza da movimentação financeira: o que o dinheiro É para o escritório,
 * independente de ser entrada ou saída. Decide em qual indicador o valor
 * entra (DRE gerencial, só caixa, valor de terceiro, base fiscal).
 *
 * `FinancialEntry.nature` é opcional: lançamento antigo continua sem valor
 * gravado e a natureza é inferida de `type`/`category`/vínculos, sem
 * reescrever o histórico.
 */

export const ENTRY_NATURES = [
  "receita_honorario",
  "receita_outros",
  "receita_financeira",
  "valor_cliente",
  "repasse_parceiro",
  "pagamento_advogado_contratado",
  "despesa_operacional",
  "marketing",
  "imposto",
  "pro_labore",
  "encargo_patronal",
  "distribuicao_lucro",
  "emprestimo_socio",
  "aporte_socio",
  "adiantamento_socio",
  "transferencia",
  "reembolso",
] as const;

export type EntryNature = (typeof ENTRY_NATURES)[number];

export const ENTRY_NATURE_LABELS: Record<EntryNature, string> = {
  receita_honorario: "Honorários",
  receita_outros: "Outras receitas",
  receita_financeira: "Juros, multa e correção",
  valor_cliente: "Valor do cliente",
  repasse_parceiro: "Repasse a parceiro",
  pagamento_advogado_contratado: "Advogado contratado",
  despesa_operacional: "Despesa operacional",
  marketing: "Marketing",
  imposto: "Impostos",
  pro_labore: "Pró-labore",
  encargo_patronal: "Encargos sobre pró-labore",
  distribuicao_lucro: "Distribuição de lucros",
  emprestimo_socio: "Empréstimo a sócio",
  aporte_socio: "Aporte de sócio",
  adiantamento_socio: "Adiantamento a sócio",
  transferencia: "Transferência entre contas",
  reembolso: "Reembolso",
};

/**
 * Onde cada natureza aparece. `dre` = resultado gerencial; `cashOnly` = só
 * fluxo de caixa (não é receita nem despesa); `thirdParty` = dinheiro que não
 * é do escritório.
 */
export type NatureBucket =
  | "revenue"
  | "financial_revenue"
  | "operating_expense"
  | "partner_payout"
  | "tax"
  | "pro_labore"
  | "distribution"
  | "cash_only"
  | "third_party";

export const NATURE_BUCKET: Record<EntryNature, NatureBucket> = {
  receita_honorario: "revenue",
  receita_outros: "revenue",
  receita_financeira: "financial_revenue",
  valor_cliente: "third_party",
  repasse_parceiro: "partner_payout",
  pagamento_advogado_contratado: "operating_expense",
  despesa_operacional: "operating_expense",
  marketing: "operating_expense",
  imposto: "tax",
  pro_labore: "pro_labore",
  encargo_patronal: "pro_labore",
  distribuicao_lucro: "distribution",
  emprestimo_socio: "cash_only",
  aporte_socio: "cash_only",
  adiantamento_socio: "cash_only",
  transferencia: "cash_only",
  reembolso: "operating_expense",
};

/** Natureza que nunca entra na DRE gerencial. */
export function isOutsideResult(nature: EntryNature): boolean {
  const bucket = NATURE_BUCKET[nature];
  return (
    bucket === "cash_only" ||
    bucket === "third_party" ||
    bucket === "distribution"
  );
}

/** Naturezas válidas para cada tipo de lançamento. */
const NATURES_BY_TYPE: Record<"receita" | "despesa", readonly EntryNature[]> = {
  receita: [
    "receita_honorario",
    "receita_outros",
    "receita_financeira",
    "valor_cliente",
    "aporte_socio",
    "transferencia",
    "reembolso",
  ],
  despesa: [
    "repasse_parceiro",
    "pagamento_advogado_contratado",
    "despesa_operacional",
    "marketing",
    "imposto",
    "pro_labore",
    "encargo_patronal",
    "distribuicao_lucro",
    "emprestimo_socio",
    "adiantamento_socio",
    "transferencia",
    "reembolso",
  ],
};

export function isEntryNature(value: unknown): value is EntryNature {
  return (
    typeof value === "string" &&
    (ENTRY_NATURES as readonly string[]).includes(value)
  );
}

export function naturesForType(type: string): readonly EntryNature[] {
  return type === "receita" ? NATURES_BY_TYPE.receita : NATURES_BY_TYPE.despesa;
}

export function isNatureCompatible(type: string, nature: EntryNature): boolean {
  return naturesForType(type).includes(nature);
}

export const CATEGORY_NATURE: Record<string, EntryNature> = {
  honorarios_contratuais: "receita_honorario",
  honorarios_sucumbenciais: "receita_honorario",
  honorarios_exito: "receita_honorario",
  consulta: "receita_honorario",
  acordo: "receita_honorario",
  cobranca: "receita_outros",
  pro_labore: "pro_labore",
  impostos: "imposto",
  marketing_publicidade: "marketing",
  correspondentes: "pagamento_advogado_contratado",
  reembolsos: "reembolso",
};

export interface NatureInput {
  type: string;
  nature?: string | null;
  category?: string | null;
  partnerLawyerId?: number | null;
  partnerPayoutInstallmentId?: number | null;
}

/**
 * Natureza efetiva de um lançamento. Gravada vale sempre que for compatível
 * com o tipo; sem ela, infere por vínculo de repasse e depois pela categoria.
 * Parcela de acordo continua `receita_honorario`: o valor do cliente embutido
 * nela é separado por `splitOfficeRevenue`, não pela natureza.
 */
export function resolveEntryNature(entry: NatureInput): EntryNature {
  if (
    isEntryNature(entry.nature) &&
    isNatureCompatible(entry.type, entry.nature)
  ) {
    return entry.nature;
  }
  if (
    entry.type === "despesa" &&
    (entry.partnerLawyerId != null || entry.partnerPayoutInstallmentId != null)
  ) {
    return "repasse_parceiro";
  }
  const byCategory = entry.category
    ? CATEGORY_NATURE[entry.category]
    : undefined;
  if (byCategory && isNatureCompatible(entry.type, byCategory)) {
    return byCategory;
  }
  return entry.type === "receita" ? "receita_outros" : "despesa_operacional";
}
