/**
 * Dados oficiais do escritório (single-office) usados na geração de documentos.
 * Fonte única: espelha o NAP de `src/lib/structured-data.ts` (organizationData).
 * Se algum dado mudar, atualize aqui e lá.
 */

export const OFFICE = {
  /** Razão social / nome do escritório. */
  name: "Karine Paulino Advocacia",
  /** Advogada responsável (single-office). */
  lawyerName: "Karine Paulino",
  /** Inscrição na OAB. */
  oab: "OAB/RS 137.760",
  /** CNPJ do escritório. */
  cnpj: "67.112.211/0001-97",
  /** Endereço completo (uma linha). */
  address:
    "Rua Marquês do Herval, 1439 - Sala 303 - Centro, Caxias do Sul - RS, CEP 95020-261",
  /** Cidade/UF do foro (usado em fechos/assinaturas). */
  cityState: "Caxias do Sul - RS",
  city: "Caxias do Sul",
  state: "RS",
  email: "advkarinecorreia@gmail.com",
  phone: "(54) 99214-3922",
} as const;
