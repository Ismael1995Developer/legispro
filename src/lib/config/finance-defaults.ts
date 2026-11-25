/**
 * Kit inicial de categorias financeiras. Escritório novo (e escritório que
 * ainda não tem nenhuma) recebe esta lista. Quem já personalizou a dele não
 * é alterado.
 */

export type FinanceGroup = "receita" | "despesa" | "geral";

export interface FinanceDefault {
  value: string;
  label: string;
  group: FinanceGroup;
}

export const DEFAULT_FINANCIAL_CATEGORIES: readonly FinanceDefault[] = [
  {
    value: "honorarios_contratuais",
    label: "Honorários contratuais",
    group: "receita",
  },
  {
    value: "honorarios_sucumbenciais",
    label: "Honorários sucumbenciais",
    group: "receita",
  },
  { value: "honorarios_exito", label: "Honorários de êxito", group: "receita" },
  { value: "consulta", label: "Consulta", group: "receita" },
  { value: "cobranca", label: "Cobrança", group: "receita" },
  { value: "acordo", label: "Acordo", group: "receita" },
  {
    value: "custas_processuais",
    label: "Custas processuais",
    group: "despesa",
  },
  { value: "deslocamento", label: "Deslocamento", group: "despesa" },
  { value: "materiais", label: "Materiais de Escritório", group: "despesa" },
  { value: "salarios", label: "Folha / Salários", group: "despesa" },
  { value: "aluguel", label: "Aluguel", group: "despesa" },
  { value: "impostos", label: "Impostos / Tributos", group: "despesa" },
  { value: "pro_labore", label: "Pró-labore", group: "despesa" },
  { value: "prestadores", label: "Prestadores", group: "despesa" },
  { value: "condominio", label: "Condomínio", group: "despesa" },
  { value: "energia", label: "Energia", group: "despesa" },
  {
    value: "internet_telefonia",
    label: "Internet / Telefonia",
    group: "despesa",
  },
  {
    value: "softwares_sistemas",
    label: "Softwares e Sistemas",
    group: "despesa",
  },
  { value: "contabilidade", label: "Contabilidade", group: "despesa" },
  {
    value: "marketing_publicidade",
    label: "Marketing / Publicidade",
    group: "despesa",
  },
  { value: "tarifas_bancarias", label: "Tarifas Bancárias", group: "despesa" },
  { value: "correspondentes", label: "Correspondentes", group: "despesa" },
  { value: "reembolsos", label: "Reembolsos", group: "despesa" },
  { value: "refeicoes", label: "Refeições", group: "despesa" },
  { value: "outros", label: "Outros", group: "geral" },
];

const GROUP_BY_VALUE = new Map(
  DEFAULT_FINANCIAL_CATEGORIES.map((item) => [item.value, item.group]),
);
const GROUP_BY_LABEL = new Map(
  DEFAULT_FINANCIAL_CATEGORIES.map((item) => [
    item.label.trim().toLowerCase(),
    item.group,
  ]),
);

export function financeGroup(value: string, label = ""): FinanceGroup {
  return (
    GROUP_BY_VALUE.get(value) ??
    GROUP_BY_LABEL.get(label.trim().toLowerCase()) ??
    "geral"
  );
}

/** Subgrupos das despesas, no mesmo recorte da tela de categorias. */
export type ExpenseBucket =
  | "operacionais"
  | "juridicas"
  | "pessoal"
  | "tecnologia"
  | "tributos"
  | "outras";

export const EXPENSE_BUCKETS: readonly {
  id: ExpenseBucket;
  title: string;
}[] = [
  { id: "operacionais", title: "Despesas operacionais" },
  { id: "juridicas", title: "Despesas jurídicas" },
  { id: "pessoal", title: "Pessoal e recursos humanos" },
  { id: "tecnologia", title: "Tecnologia e marketing" },
  { id: "tributos", title: "Tributos e administração" },
  { id: "outras", title: "Outras despesas" },
];

const EXPENSE_BUCKET_BY_VALUE: Record<string, ExpenseBucket> = {
  aluguel: "operacionais",
  condominio: "operacionais",
  energia: "operacionais",
  internet_telefonia: "operacionais",
  materiais: "operacionais",
  custas_processuais: "juridicas",
  deslocamento: "juridicas",
  correspondentes: "juridicas",
  salarios: "pessoal",
  pro_labore: "pessoal",
  prestadores: "pessoal",
  softwares_sistemas: "tecnologia",
  marketing_publicidade: "tecnologia",
  impostos: "tributos",
  contabilidade: "tributos",
  tarifas_bancarias: "tributos",
  refeicoes: "outras",
  reembolsos: "outras",
};

export function expenseBucket(value: string): ExpenseBucket {
  return EXPENSE_BUCKET_BY_VALUE[value] ?? "outras";
}

/** Só preenche quem está com a lista vazia. */
export function financialDefaultsToSeed(
  existingCount: number,
): FinanceDefault[] {
  if (existingCount > 0) return [];
  return [...DEFAULT_FINANCIAL_CATEGORIES];
}
