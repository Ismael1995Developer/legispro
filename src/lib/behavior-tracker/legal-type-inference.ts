/**
 * Inferência de tipo de direito baseado em URLs visitadas
 * Mapeia rotas para categorias jurídicas
 */

const LEGAL_TYPE_MAP: Record<string, string> = {
  // Direito Trabalhista
  "/servicos/trabalho": "Direito Trabalhista",
  "/servicos/trabalho/elaboracao-rescisao-contratual":
    "Direito Trabalhista - Elaboração e Rescisão Contratual",
  "/servicos/trabalho/verbas-rescisorias":
    "Direito Trabalhista - Verbas Rescisórias",
  "/servicos/trabalho/acidente-trabalho":
    "Direito Trabalhista - Acidente de Trabalho",
  "/servicos/trabalho/assedio-moral-sexual":
    "Direito Trabalhista - Assédio Moral e Sexual",
  "/servicos/trabalho/consultoria-empresas":
    "Direito Trabalhista - Consultoria Empresarial",

  // Direito Previdenciário
  "/servicos/previdenciario": "Direito Previdenciário",
  "/servicos/previdenciario/auxilio-doenca":
    "Direito Previdenciário - Auxílio-Doença",
  "/servicos/previdenciario/acao-contra-inss":
    "Direito Previdenciário - Ação Judicial Contra o INSS",
  "/servicos/previdenciario/bpc-loas": "Direito Previdenciário - BPC/LOAS",

  // Direito Penal/Criminal
  "/servicos/penal": "Direito Penal",
  "/servicos/penal/defesa-criminal": "Direito Penal - Defesa Criminal",
  "/servicos/penal/habeas-corpus": "Direito Penal - Habeas Corpus",
  "/servicos/penal/medidas-protetivas": "Direito Penal - Medidas Protetivas",
  "/servicos/penal/execucao-penal": "Direito Penal - Execução Penal",
  "/servicos/criminal": "Direito Criminal",

  // Direito de Família
  "/servicos/familia": "Direito de Família",

  // Direito Civil
  "/servicos/civel": "Direito Civil",
  "/servicos/civil": "Direito Civil",

  // Direito Empresarial
  "/servicos/empresarial": "Direito Empresarial",
};

/**
 * Infere tipo de direito baseado em uma URL
 */
export function inferLegalTypeFromUrl(url: string): string | null {
  // Normalizar URL (remover query params e hash)
  const normalized = url.split("?")[0].split("#")[0];

  // Buscar correspondência exata
  if (LEGAL_TYPE_MAP[normalized]) {
    return LEGAL_TYPE_MAP[normalized];
  }

  // Buscar correspondência parcial (prefixo)
  for (const [path, type] of Object.entries(LEGAL_TYPE_MAP)) {
    if (normalized.startsWith(path)) {
      return type;
    }
  }

  return null;
}

/**
 * Infere tipo de direito baseado em múltiplas URLs visitadas
 * Retorna o tipo mais frequente
 */
export function inferLegalTypeFromVisits(
  visits: Array<{ page: string }>,
): string | null {
  const typeCounts: Record<string, number> = {};

  visits.forEach((visit) => {
    const type = inferLegalTypeFromUrl(visit.page);
    if (type) {
      typeCounts[type] = (typeCounts[type] || 0) + 1;
    }
  });

  if (Object.keys(typeCounts).length === 0) {
    return null;
  }

  // Retornar tipo mais frequente
  const sorted = Object.entries(typeCounts).sort((a, b) => b[1] - a[1]);
  return sorted[0][0];
}

/**
 * Infere tipo de direito baseado em origem de clique
 */
export function inferLegalTypeFromOrigin(origin: string): string | null {
  return inferLegalTypeFromUrl(origin);
}
