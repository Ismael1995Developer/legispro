/**
 * Validação e formatação de CPF/CNPJ — funções puras, sem dependências.
 * Não havia validador de documentos no projeto; centralizado aqui para o
 * módulo de Clientes (Fase C) e coberto por testes unitários.
 */

/** Remove tudo que não for dígito. */
export function onlyDigits(value: string | null | undefined): string {
  return (value ?? "").replace(/\D/g, "");
}

/** Valida CPF pelos dígitos verificadores. Aceita com ou sem máscara. */
export function isValidCpf(value: string | null | undefined): boolean {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false; // todos os dígitos iguais

  const check = (len: number): number => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };

  return check(9) === Number(cpf[9]) && check(10) === Number(cpf[10]);
}

/** Valida CNPJ pelos dígitos verificadores. Aceita com ou sem máscara. */
export function isValidCnpj(value: string | null | undefined): boolean {
  const cnpj = onlyDigits(value);
  if (cnpj.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(cnpj)) return false;

  const check = (len: number): number => {
    let sum = 0;
    let weight = len - 7; // 12 dígitos → peso inicial 5; 13 → 6
    for (let i = 0; i < len; i++) {
      sum += Number(cnpj[i]) * weight;
      weight = weight === 2 ? 9 : weight - 1;
    }
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };

  return check(12) === Number(cnpj[12]) && check(13) === Number(cnpj[13]);
}

/** Formata um CPF (000.000.000-00). Devolve o valor original se não tiver 11 dígitos. */
export function formatCpf(value: string | null | undefined): string {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11) return value ?? "";
  return cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
}

/** Formata um CNPJ (00.000.000/0000-00). Devolve o valor original se não tiver 14 dígitos. */
export function formatCnpj(value: string | null | undefined): string {
  const cnpj = onlyDigits(value);
  if (cnpj.length !== 14) return value ?? "";
  return cnpj.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
}

/** Formata como CPF ou CNPJ conforme o nº de dígitos (fallback: valor original). */
export function formatCpfCnpj(value: string | null | undefined): string {
  const digits = onlyDigits(value);
  if (digits.length === 11) return formatCpf(digits);
  if (digits.length === 14) return formatCnpj(digits);
  return value ?? "";
}

/** Máscara progressiva de CPF para inputs (aplica enquanto digita). */
export function maskCpf(value: string): string {
  return onlyDigits(value)
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

/** Máscara progressiva de CNPJ para inputs (aplica enquanto digita). */
export function maskCnpj(value: string): string {
  return onlyDigits(value)
    .slice(0, 14)
    .replace(/(\d{2})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1/$2")
    .replace(/(\d{4})(\d{1,2})$/, "$1-$2");
}
