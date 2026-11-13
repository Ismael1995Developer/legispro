/**
 * Regras puras da IA na tela (Feature-027.5): quando a IA pode ser usada e
 * como a proposta de cadastro vira valores do formulário de cliente.
 */
import { maskCnpj, maskCpf } from "@/lib/clientes/cpf-cnpj";
import { MARITAL_STATUSES } from "@/lib/clientes/types";

export interface IaStatusLike {
  available: boolean;
  enabled?: boolean;
  termsAccepted?: boolean;
  balanceCents?: number;
  models?: unknown[];
}

/**
 * Por que a IA não pode ser usada agora. `"unavailable"` = esconder (desligada,
 * sem ponte, sem modelo no plano); texto = mostrar o que falta; `null` = pode.
 */
export function iaBlocker(status: IaStatusLike | null): string | null {
  if (!status?.available || !status.enabled) return "unavailable";
  if (!status.models || status.models.length === 0) return "unavailable";
  if (!status.termsAccepted) {
    return "O titular da conta precisa aceitar os termos de IA em Plano, extras e serviços.";
  }
  if ((status.balanceCents ?? 0) <= 0) {
    return "Sem saldo de IA. Faça uma recarga em Plano, extras e serviços.";
  }
  return null;
}

/**
 * Campos da proposta que podem entrar no formulário: só chaves de texto que o
 * formulário tem, documento com máscara, tipo e estado civil do vocabulário.
 */
export function applicableCadastroFields(
  fields: Record<string, string>,
  formTextKeys: readonly string[],
): [string, string][] {
  const out: [string, string][] = [];
  for (const [key, raw] of Object.entries(fields)) {
    if (!formTextKeys.includes(key) || typeof raw !== "string") continue;
    const value =
      key === "cpf" ? maskCpf(raw) : key === "cnpj" ? maskCnpj(raw) : raw;
    if (key === "type" && value !== "PF" && value !== "PJ") continue;
    if (
      key === "maritalStatus" &&
      !(MARITAL_STATUSES as readonly string[]).includes(value)
    ) {
      continue;
    }
    out.push([key, value]);
  }
  return out;
}
