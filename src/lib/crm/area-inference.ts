/**
 * Inferência de área jurídica — versão server-side.
 * Porta de src/lib/behavior-tracker/legal-type-inference.ts + resolução
 * entre a área declarada (assistente) e a inferida (navegação).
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

/** Infere a área a partir de uma URL (match exato ou por prefixo). */
export function inferAreaFromUrl(url: string): string | null {
  const normalized = url.split("?")[0].split("#")[0];

  if (LEGAL_TYPE_MAP[normalized]) {
    return LEGAL_TYPE_MAP[normalized];
  }

  for (const [path, type] of Object.entries(LEGAL_TYPE_MAP)) {
    if (normalized.startsWith(path)) {
      return type;
    }
  }

  return null;
}

/** Infere a área mais frequente a partir das páginas visitadas. */
export function inferAreaFromVisits(
  visits: Array<{ page: string }>,
): string | null {
  const counts: Record<string, number> = {};

  for (const visit of visits) {
    const type = inferAreaFromUrl(visit.page);
    if (type) counts[type] = (counts[type] || 0) + 1;
  }

  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  return sorted[0]?.[0] ?? null;
}

/** Área efetiva: a declarada (assistente) tem prioridade sobre a inferida. */
export function resolveEffectiveArea(
  declaredArea?: string | null,
  inferredArea?: string | null,
): string | null {
  const declared = declaredArea?.trim();
  if (declared) return declared;
  const inferred = inferredArea?.trim();
  return inferred || null;
}
