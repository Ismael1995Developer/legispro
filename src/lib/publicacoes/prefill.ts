/**
 * Pré-preenchimento de "Cadastrar processo a partir da publicação" — função
 * pura. Deriva do CNJ (NNNNNNN-DD.AAAA.J.TR.OOOO) o segmento de justiça (J)
 * e o tribunal (TR) para sugerir área e UF; a pessoa confere e escolhe o
 * cliente no formulário. Nada aqui é gravado sem confirmação.
 */

import { formatCnj, onlyDigits } from "@/lib/processos/cnj";

/** TJs (J=8): código TR em ordem alfabética das UFs (Res. CNJ 65/2008). */
const TJ_UF: Record<string, string> = {
  "01": "AC",
  "02": "AL",
  "03": "AP",
  "04": "AM",
  "05": "BA",
  "06": "CE",
  "07": "DF",
  "08": "ES",
  "09": "GO",
  "10": "MA",
  "11": "MT",
  "12": "MS",
  "13": "MG",
  "14": "PA",
  "15": "PB",
  "16": "PR",
  "17": "PE",
  "18": "PI",
  "19": "RJ",
  "20": "RN",
  "21": "RS",
  "22": "RO",
  "23": "RR",
  "24": "SC",
  "25": "SE",
  "26": "SP",
  "27": "TO",
};

/** TRTs (J=5): UF da sede de cada região (TRT10 cobre DF/TO; TRT11 AM/RR;
 * TRT14 RO/AC — sugere a sede). */
const TRT_UF: Record<string, string> = {
  "01": "RJ",
  "02": "SP",
  "03": "MG",
  "04": "RS",
  "05": "BA",
  "06": "PE",
  "07": "CE",
  "08": "PA",
  "09": "PR",
  "10": "DF",
  "11": "AM",
  "12": "SC",
  "13": "PB",
  "14": "RO",
  "15": "SP",
  "16": "MA",
  "17": "ES",
  "18": "GO",
  "19": "AL",
  "20": "SE",
  "21": "RN",
  "22": "PI",
  "23": "MT",
  "24": "MS",
};

/**
 * Sigla do tribunal pelo próprio número (segmento J e código TR, Resolução
 * CNJ 65/2008), só para os segmentos com regra fixa: TJ (J=8), TRT (J=5) e
 * TRF (J=4). Os demais ficam nulos: nada é presumido.
 */
export function tribunalFromCnj(processNumber: string | null): string | null {
  const digits = onlyDigits(processNumber);
  if (digits.length !== 20) return null;
  const segment = digits[13];
  const tr = digits.slice(14, 16);
  if (segment === "8") {
    const uf = TJ_UF[tr];
    if (!uf) return null;
    return uf === "DF" ? "TJDFT" : `TJ${uf}`;
  }
  if (segment === "5") return TRT_UF[tr] ? `TRT${Number(tr)}` : null;
  if (segment === "4") {
    const region = Number(tr);
    return region >= 1 && region <= 6 ? `TRF${region}` : null;
  }
  return null;
}

export interface ProcessPrefill {
  processNumber: string; // com máscara
  area: "trabalhista" | null;
  state: string | null;
  court: string | null;
  description: string | null;
}

export function buildProcessPrefill(publication: {
  processNumber: string | null;
  orgao: string | null;
  classe: string | null;
}): ProcessPrefill | null {
  const digits = onlyDigits(publication.processNumber);
  if (digits.length !== 20) return null;
  const segment = digits[13];
  const tr = digits.slice(14, 16);
  const state =
    segment === "8"
      ? (TJ_UF[tr] ?? null)
      : segment === "5"
        ? (TRT_UF[tr] ?? null)
        : null;
  return {
    processNumber: formatCnj(digits),
    area: segment === "5" ? "trabalhista" : null,
    state,
    court: publication.orgao,
    description: publication.classe,
  };
}
