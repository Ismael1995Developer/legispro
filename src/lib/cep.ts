/**
 * Busca de endereço por CEP (ViaCEP — API pública gratuita).
 * Usado no cadastro de cliente e no atendimento: ao informar o CEP, preenche
 * logradouro/bairro/cidade/UF automaticamente.
 */

export interface CepAddress {
  address: string; // logradouro
  neighborhood: string; // bairro
  city: string; // localidade
  state: string; // UF
}

/** Mantém só dígitos do CEP. */
export function cepDigits(cep: string): string {
  return cep.replace(/\D/g, "").slice(0, 8);
}

/**
 * Consulta o CEP no ViaCEP. Retorna o endereço ou `null` (CEP incompleto,
 * inexistente ou falha de rede). Não lança.
 */
export async function fetchAddressByCep(
  cep: string,
): Promise<CepAddress | null> {
  const digits = cepDigits(cep);
  if (digits.length !== 8) return null;
  try {
    // Feature-046.5: ViaCEP fora do ar não trava o formulário.
    const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`, {
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.erro) return null;
    return {
      address: data.logradouro ?? "",
      neighborhood: data.bairro ?? "",
      city: data.localidade ?? "",
      state: data.uf ?? "",
    };
  } catch {
    return null;
  }
}
