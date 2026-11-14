/**
 * Parsing de valores monetários digitados pelo usuário. Aceita tanto o
 * formato BR ("1.500,00" — ponto de milhar, vírgula decimal) quanto o
 * simples ("1500" ou "1500.50"). Retorna NaN se não for parseável; quem
 * chama decide como tratar (Zod rejeita, UI mostra erro).
 *
 * Sem vírgula, ponto seguido de exatamente 3 dígitos em todos os grupos
 * ("1.500", "12.345.678") é separador de MILHAR, como se escreve no Brasil:
 * antes "1.500" virava R$ 1,50 em silêncio (Feature-031.4). Centavo tem 2
 * casas, então "1500.50" e "1.5" continuam decimais.
 */
const THOUSANDS_ONLY_RE = /^\d{1,3}(\.\d{3})+$/;

export function parseMoneyInput(v: string): number {
  const s = v.trim();
  if (s.includes(",")) {
    return Number(s.replace(/\./g, "").replace(",", "."));
  }
  if (THOUSANDS_ONLY_RE.test(s)) {
    return Number(s.replace(/\./g, ""));
  }
  return Number(s);
}

/**
 * Normaliza texto colado (Ctrl+V, menu "Colar") num campo de moeda. Aceita
 * "1500", "1500,50", "1.500,50" e "R$ 1.500,50" — descarta tudo que não seja
 * dígito/ponto/vírgula e usa a mesma regra de `parseMoneyInput` (vírgula =
 * decimal). Retorna NaN se não houver nenhum dígito colado.
 */
export function parsePastedAmount(raw: string): number {
  const cleaned = raw.replace(/[^\d.,]/g, "").trim();
  if (!cleaned) return NaN;
  if (cleaned.includes(",")) {
    return parseMoneyInput(cleaned);
  }
  return Number(cleaned.replace(/\./g, ""));
}

/**
 * Converte um campo `Decimal` do Prisma (ou já `number`) para `number` puro,
 * usado na fronteira repositório -> DTO. Campos monetários são armazenados
 * como Decimal no banco (evita erro de arredondamento em disco); a partir daí
 * a aplicação trabalha com `number` normalmente, como já fazia antes.
 */
export function decimalToNumber(
  value: { toNumber(): number } | number | null | undefined,
): number {
  if (value == null) return 0;
  return typeof value === "number" ? value : value.toNumber();
}

export function decimalToNumberOrNull(
  value: { toNumber(): number } | number | null | undefined,
): number | null {
  if (value == null) return null;
  return typeof value === "number" ? value : value.toNumber();
}

/**
 * Soma valores em reais arredondando CADA parcela ao centavo (meio centavo
 * para cima) e somando em centavos inteiros: 0,10 + 0,20 = 0,30. É a regra da
 * Visão Geral do Financeiro (financeiro/overview.ts) — todo agregador de
 * dinheiro usa esta função para as telas não divergirem em centavos (a
 * participação percentual de parceiro gera fração de centavo por lançamento).
 */
export function sumMoney<T>(
  items: readonly T[],
  amountOf: (item: T) => number,
): number {
  const cents = items.reduce(
    (sum, item) => sum + Math.round(amountOf(item) * 100),
    0,
  );
  return cents / 100;
}
