/**
 * Parsing de valores monetários digitados pelo usuário. Aceita tanto o
 * formato BR ("1.500,00" — ponto de milhar, vírgula decimal) quanto o
 * simples ("1500" ou "1500.50"). Retorna NaN se não for parseável; quem
 * chama decide como tratar (Zod rejeita, UI mostra erro).
 */
export function parseMoneyInput(v: string): number {
  const s = v.trim();
  if (s.includes(",")) {
    return Number(s.replace(/\./g, "").replace(",", "."));
  }
  return Number(s);
}
