/**
 * Número único de processo (CNJ) — máscara e validação.
 * Formato: NNNNNNN-DD.AAAA.J.TR.OOOO (20 dígitos).
 * Funções puras, testáveis. `isValidCnjFormat` confere só o comprimento;
 * `isValidCnj` confere também o dígito verificador (módulo 97, Resolução
 * CNJ 65/2008).
 */

/** Remove tudo que não for dígito. */
export function onlyDigits(value: string | null | undefined): string {
  return (value ?? "").replace(/\D/g, "");
}

/** Máscara progressiva do número CNJ para inputs (aplica enquanto digita). */
export function maskCnj(value: string): string {
  const d = onlyDigits(value).slice(0, 20);
  let out = d.slice(0, 7);
  if (d.length > 7) out += "-" + d.slice(7, 9);
  if (d.length > 9) out += "." + d.slice(9, 13);
  if (d.length > 13) out += "." + d.slice(13, 14);
  if (d.length > 14) out += "." + d.slice(14, 16);
  if (d.length > 16) out += "." + d.slice(16, 20);
  return out;
}

/** Formata um CNJ completo (20 dígitos). Devolve o valor original se incompleto. */
export function formatCnj(value: string | null | undefined): string {
  const d = onlyDigits(value);
  if (d.length !== 20) return value ?? "";
  return maskCnj(d);
}

/** Valida o formato do CNJ (exatamente 20 dígitos). */
export function isValidCnjFormat(value: string | null | undefined): boolean {
  return onlyDigits(value).length === 20;
}

/**
 * Dígito verificador (DD) esperado para um CNJ de 20 dígitos: ISO 7064
 * MOD 97-10 sobre NNNNNNN AAAA J TR OOOO seguido de "00". Calculado dígito a
 * dígito para não depender de BigInt.
 */
export function cnjCheckDigits(digits: string): string | null {
  if (!/^\d{20}$/.test(digits)) return null;
  const base = digits.slice(0, 7) + digits.slice(9, 20) + "00";
  let rest = 0;
  for (const char of base) rest = (rest * 10 + Number(char)) % 97;
  return String(98 - rest).padStart(2, "0");
}

/** CNJ completo e com dígito verificador correto. */
export function isValidCnj(value: string | null | undefined): boolean {
  const digits = onlyDigits(value);
  return digits.length === 20 && cnjCheckDigits(digits) === digits.slice(7, 9);
}

/** Mensagem única para CNJ recusado (formulário, API e repositório). */
export function cnjValidationMessage(
  value: string | null | undefined,
): string | null {
  const digits = onlyDigits(value);
  if (digits.length !== 20) return "Número CNJ deve ter 20 dígitos";
  if (!isValidCnj(digits))
    return "Número CNJ inválido: o dígito verificador não confere. Confira o número.";
  return null;
}
