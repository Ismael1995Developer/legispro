/**
 * Base fiscal mensal — pura, em centavos, separada da receita gerencial.
 *
 * Entra: honorários e outras receitas PRÓPRIAS (parte do escritório; o
 * valor do cliente embutido em parcela de acordo nunca entra). Não entra:
 * receita financeira (juros/multa/correção), valores de terceiros,
 * aporte/transferência/reembolso, `fiscalStatus = nao_aplicavel`.
 * Repasse a parceiro NÃO é excluído (exclusão só com parceria formalizada,
 * decisão do contador). Desconto não reduz a base (vale o valor original).
 *
 * Eixo (Res. CGSN 196/2026 — confirmar com o contador):
 *  - meses até 2026-12: caixa (recebido no mês);
 *  - meses a partir de 2027-01: competência fiscal; receita com competência
 *    anterior a 2027 recebida em 2027+ entra no mês do recebimento, salvo se
 *    marcada `tributado_anteriormente` (já oferecida em 2026).
 */
import { resolveEntryNature } from "@/lib/financeiro/nature";

export const COMPETENCE_START = "2027-01";

const FISCAL_NATURES = new Set(["receita_honorario", "receita_outros"]);

export interface FiscalEntry {
  id: number;
  type: string;
  nature: string | null;
  category: string | null;
  partnerLawyerId: number | null;
  partnerPayoutInstallmentId: number | null;
  amountCents: number;
  originalAmountCents: number | null;
  /** Honorários da parcela de acordo (contratual + sucumbência), se for parcela. */
  agreementFeeCents: number | null;
  fiscalStatus: string | null;
  fiscalCompetenceMonth: string | null;
  invoiceIssuedAt: string | null;
  serviceDate: string | null;
  competenceMonth: string | null;
  dueDate: string;
  canceled: boolean;
  /** Pagamentos efetivos (liquidações `pagamento` não estornadas). Vazio
   * em título legado sem liquidação: usa `legacyPaid`. */
  payments: { date: string; amountCents: number }[];
  legacyPaid: { date: string; amountCents: number } | null;
}

export function isFiscalRevenue(entry: FiscalEntry): boolean {
  if (entry.type !== "receita" || entry.canceled) return false;
  if (entry.fiscalStatus === "nao_aplicavel") return false;
  return FISCAL_NATURES.has(resolveEntryNature(entry));
}

/** Mês de competência fiscal ("AAAA-MM"): competência fiscal › emissão da
 * nota › data do serviço › competência gerencial › vencimento. */
export function fiscalCompetenceKey(entry: FiscalEntry): string {
  const source =
    entry.fiscalCompetenceMonth ??
    entry.invoiceIssuedAt ??
    entry.serviceDate ??
    entry.competenceMonth ??
    entry.dueDate;
  return source.slice(0, 7);
}

/** Valor fiscal cheio: honorários do escritório (parcela de acordo) ou o
 * valor original do título. */
export function fiscalValueCents(entry: FiscalEntry): number {
  if (entry.agreementFeeCents != null) return entry.agreementFeeCents;
  return entry.originalAmountCents ?? entry.amountCents;
}

/** Recebido por mês, só a parte do escritório (proporcional). */
function officePaidByMonth(entry: FiscalEntry): Map<string, number> {
  const out = new Map<string, number>();
  const payments =
    entry.payments.length > 0
      ? entry.payments
      : entry.legacyPaid
        ? [entry.legacyPaid]
        : [];
  if (entry.amountCents <= 0) return out;
  const ratio =
    entry.agreementFeeCents != null
      ? entry.agreementFeeCents / entry.amountCents
      : 1;
  for (const p of payments) {
    const month = p.date.slice(0, 7);
    out.set(
      month,
      (out.get(month) ?? 0) + Math.round(p.amountCents * Math.min(ratio, 1)),
    );
  }
  return out;
}

export interface MonthlyBase {
  /** Centavos por mês. */
  byMonth: Record<string, number>;
  /** Títulos com competência anterior a 2027 recebidos em 2027+ sem marca —
   * entram pelo recebimento; o contador confirma se já foram tributados. */
  transitionEntryIds: number[];
}

export function monthlyFiscalBase(
  entries: readonly FiscalEntry[],
  months: readonly string[],
): MonthlyBase {
  const wanted = new Set(months);
  const byMonth: Record<string, number> = Object.fromEntries(
    months.map((m) => [m, 0]),
  );
  const transition = new Set<number>();
  const add = (month: string, cents: number) => {
    if (wanted.has(month)) byMonth[month] = (byMonth[month] ?? 0) + cents;
  };

  for (const entry of entries) {
    if (!isFiscalRevenue(entry)) continue;
    const competence = fiscalCompetenceKey(entry);
    const previouslyTaxed = entry.fiscalStatus === "tributado_anteriormente";
    const paid = officePaidByMonth(entry);

    for (const [month, cents] of paid) {
      if (month < COMPETENCE_START) add(month, cents);
      else if (competence < COMPETENCE_START && !previouslyTaxed) {
        add(month, cents);
        if (wanted.has(month)) transition.add(entry.id);
      }
    }
    if (competence >= COMPETENCE_START && !previouslyTaxed)
      add(competence, fiscalValueCents(entry));
  }
  return { byMonth, transitionEntryIds: [...transition].sort((a, b) => a - b) };
}
