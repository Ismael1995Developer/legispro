/**
 * Gerador de parcelas de um título financeiro — função pura, sem banco.
 * Divide o valor em N parcelas (2 casas), ajustando a última para a soma fechar
 * exatamente, e distribui vencimentos mensais. Testado.
 */

export interface Installment {
  number: number;
  amount: number;
  dueDate: Date;
}

export interface InstallmentPlan {
  total: number;
  count: number;
  firstDueDate: Date | string;
}

/** Soma `months` meses a uma data, preservando o dia (ajusta fim de mês). */
export function addMonths(base: Date, months: number): Date {
  const day = base.getDate();
  const d = new Date(base.getFullYear(), base.getMonth() + months, 1);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay));
  return d;
}

export function generateInstallments(plan: InstallmentPlan): Installment[] {
  const count = Math.max(1, Math.floor(plan.count));
  const totalCents = Math.round(plan.total * 100);
  const base = Math.floor(totalCents / count);
  const remainder = totalCents - base * count; // sobra de centavos (vai na última)
  const first = new Date(plan.firstDueDate);

  const result: Installment[] = [];
  for (let i = 0; i < count; i++) {
    const cents = i === count - 1 ? base + remainder : base;
    result.push({
      number: i + 1,
      amount: cents / 100,
      dueDate: addMonths(first, i),
    });
  }
  return result;
}
