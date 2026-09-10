/**
 * Dados oficiais do escritório (single-office) usados na geração de
 * documentos (cabeçalho do PDF, variáveis {{nome_escritorio}} etc. em
 * render.ts) e como padrão de OAB do DJEN (src/lib/djen/client.ts) quando o
 * tenant não configurou a própria OAB em Configurações → Integrações.
 *
 * DECOUPLE-DOC-01/TENANT-01 (docs/legispro/decoupling/KARINE_SITE_INVENTORY.md)
 * — antes hardcoded com a identidade real da Karine Paulino Advocacia: todo
 * tenant que gerasse um documento, ou que não tivesse configurado a própria
 * OAB no DJEN, herdava silenciosamente o nome/OAB/CNPJ/endereço dela. Não há
 * hoje (Fase 1.1/1.2) um "escritório" por tenant no schema — só
 * `Tenant.branding`/`Tenant.contact` (Json?, não usados ainda) — então o
 * valor vem de configuração de ambiente do operador da plataforma, nunca de
 * uma identidade pessoal fixa; ausente, cada campo fica vazio (documentos
 * gerados sem essa linha preenchida; DJEN sem OAB configurada não busca
 * publicação de ninguém — ver fetchPublicacoes, que já trata `numero` vazio
 * como "sem resultado", nunca busca a OAB de outra pessoa).
 */

function officeEnv(name: string): string {
  return process.env[`OFFICE_${name}`]?.trim() || "";
}

export const OFFICE = {
  /** Razão social / nome do escritório. */
  name: officeEnv("NAME"),
  /** Advogado(a) responsável (single-office). */
  lawyerName: officeEnv("LAWYER_NAME"),
  /** Inscrição na OAB (ex.: "OAB/RS 137.760"). */
  oab: officeEnv("OAB"),
  /** CNPJ do escritório. */
  cnpj: officeEnv("CNPJ"),
  /** Endereço completo (uma linha). */
  address: officeEnv("ADDRESS"),
  /** Cidade/UF do foro (usado em fechos/assinaturas). */
  cityState: officeEnv("CITY_STATE"),
  city: officeEnv("CITY"),
  state: officeEnv("STATE"),
  email: officeEnv("EMAIL"),
  phone: officeEnv("PHONE"),
} as const;
