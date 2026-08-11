/**
 * Cálculos financeiros puros da Rentabilidade — sem I/O, para poder testar
 * sem banco. Regra de ouro do módulo inteiro (repetida em todo o prompt da
 * tarefa): NUNCA confundir valor recebido pelo cliente com receita do
 * escritório. Toda função aqui espera receber já a receita REAL (honorários
 * + sucumbência — ver `src/lib/financeiro/office-revenue.ts`), nunca o valor
 * bruto do acordo/causa. A disciplina de "qual número entra aqui" é do
 * `repository.ts`, que é quem consulta o Prisma.
 *
 * Todo indicador que divide por uma base que pode ser zero devolve `null`
 * (nunca 0 fake) — a UI mostra "Sem dados suficientes" nesse caso, nunca um
 * número que pareça real (Épico 04).
 */

export function calculateResult(receita: number, despesas: number): number {
  return receita - despesas;
}

/** Margem = resultado / receita, em percentual. `null` sem receita (não faz
 * sentido "margem de 0%" quando não houve nenhuma venda no período). */
export function calculateMargin(
  receita: number,
  resultado: number,
): number | null {
  if (receita <= 0) return null;
  return (resultado / receita) * 100;
}

/** Ticket médio = receita / quantidade (contratos, clientes ou processos —
 * o chamador decide qual contagem passar; ver Épico 10, não misturar). */
export function calculateAverageTicket(
  receita: number,
  count: number,
): number | null {
  if (count <= 0) return null;
  return receita / count;
}

/** LTV de UM cliente = receita real acumulada dele durante todo o
 * relacionamento (soma de honorários + sucumbência + outras receitas do
 * escritório) — não é uma fórmula, é a própria receita acumulada do
 * cliente. Exposta aqui só para deixar o conceito nomeado/documentado. */
export function clientLTV(accumulatedOfficeRevenue: number): number {
  return accumulatedOfficeRevenue;
}

/** LTV médio da carteira = média do LTV entre clientes que já têm alguma
 * receita (clientes com LTV=0 não entram — ainda não geraram nada para
 * calcular média sobre). `null` sem nenhum cliente com receita. */
export function calculateAverageLTV(clientRevenues: number[]): number | null {
  const withRevenue = clientRevenues.filter((value) => value > 0);
  if (withRevenue.length === 0) return null;
  return (
    withRevenue.reduce((sum, value) => sum + value, 0) / withRevenue.length
  );
}

/** CPL = investimento no canal / leads atribuídos ao canal. */
export function calculateCPL(
  investimento: number,
  leads: number,
): number | null {
  if (leads <= 0) return null;
  return investimento / leads;
}

/** CAC = investimento / novos clientes adquiridos no período (pode ser
 * recortado por canal quando o chamador já filtrou os dois lados). */
export function calculateCAC(
  investimento: number,
  novosClientes: number,
): number | null {
  if (novosClientes <= 0) return null;
  return investimento / novosClientes;
}

/** ROAS = RECEITA DO ESCRITÓRIO atribuída ao canal / investimento no canal.
 * O chamador nunca deve passar o valor bruto do acordo/causa aqui — ver
 * exemplo no cabeçalho do arquivo e o teste do cenário do prompt. */
export function calculateROAS(
  receitaAtribuida: number,
  investimento: number,
): number | null {
  if (investimento <= 0) return null;
  return receitaAtribuida / investimento;
}

/** LTV/CAC — indicador de saúde de aquisição (regra de bolso: >3x é
 * saudável). `null` sem CAC calculável (nenhum cliente novo no período). */
export function calculateLtvCacRatio(
  ltv: number | null,
  cac: number | null,
): number | null {
  if (ltv === null || cac === null || cac <= 0) return null;
  return ltv / cac;
}

/** Percentual recebido — usado tanto para honorários quanto sucumbência
 * (Épico 13): recebido / previsto, em percentual. */
export function calculatePercentReceived(
  recebido: number,
  previsto: number,
): number | null {
  if (previsto <= 0) return null;
  return (recebido / previsto) * 100;
}

/** Variação percentual vs período anterior — mesmo cálculo já usado no
 * Dashboard executivo (`ExecutiveCards`), reproduzido aqui para os cards de
 * Rentabilidade não dependerem de um componente de outro módulo. `null`
 * quando a base anterior é zero (variação percentual não é definida). */
export function calculatePeriodChange(
  current: number,
  previous: number,
): number | null {
  if (previous === 0) return null;
  return ((current - previous) / previous) * 100;
}
