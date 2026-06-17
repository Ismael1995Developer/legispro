/**
 * Número único de processo (CNJ) — máscara e validação de formato.
 * Formato: NNNNNNN-DD.AAAA.J.TR.OOOO (20 dígitos).
 * Funções puras, testáveis. (A validação do dígito verificador módulo-97
 * fica como melhoria futura; aqui validamos o formato/comprimento.)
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
