/**
 * Classificação determinística (sem IA) de eventos importados do Google
 * Agenda nas categorias internas, por palavras-chave no título/descrição.
 * Ignora maiúsculas/minúsculas e acentos. Fallback: OUTRO.
 */

import type { AgendaCategory } from "./labels";

function normalize(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

const RULES: { keywords: string[]; category: AgendaCategory }[] = [
  { keywords: ["audiencia"], category: "AUDIENCIA" },
  { keywords: ["pericia", "pericial"], category: "PERICIA" },
  { keywords: ["prazo", "vencimento", "data limite"], category: "PRAZO" },
  {
    keywords: ["reuniao", "meet", "teams", "zoom"],
    category: "REUNIAO",
  },
  {
    keywords: ["agendamento", "atendimento", "consulta"],
    category: "AGENDAMENTO",
  },
];

export function classifyGoogleEvent(input: {
  title: string;
  description?: string | null;
}): AgendaCategory {
  const haystack = normalize(`${input.title} ${input.description ?? ""}`);
  for (const rule of RULES) {
    if (rule.keywords.some((kw) => haystack.includes(kw))) {
      return rule.category;
    }
  }
  return "OUTRO";
}
