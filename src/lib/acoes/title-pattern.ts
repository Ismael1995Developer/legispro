/**
 * Sugestão de título da ação. O grupo do tipo manda na fórmula das partes
 * (reclamante só no trabalhista, contribuinte no tributário, e assim por
 * diante). Sem tipo da lista, usa a área do fluxo. Sem os dois, o exemplo
 * fica neutro.
 */

import { actionTypeGroupName } from "./action-types";
import { normalizeArea } from "./pipelines";

export interface TitleSuggestion {
  /** Texto do placeholder, visível com o campo vazio. */
  example: string;
  /** Frase abaixo do campo, visível mesmo com o título preenchido. */
  hint: string;
}

interface PartyNames {
  parties: string;
  roles: string;
  sample: string;
}

const AUTOR_REU: PartyNames = {
  parties: "Nome do autor x Nome do réu",
  roles: "autor (quem pede) x réu (quem responde)",
  sample: "Cobrança – Oficina Azul x Carlos Mendes",
};

const FORMULAS: Record<string, PartyNames> = {
  Trabalhista: {
    parties: "Nome do reclamante x Nome da reclamada",
    roles: "reclamante (quem pede) x reclamada (quem é cobrada)",
    sample: "Trabalhista – Maria Silva x RAV Correntes",
  },
  Previdenciário: {
    parties: "Nome do segurado x INSS",
    roles: "segurado (quem pede) x INSS",
    sample: "Aposentadoria por idade – João Souza x INSS",
  },
  "Direito sindical": {
    parties: "Nome do sindicato x Nome da empresa",
    roles: "sindicato x empresa",
    sample: "Direito Sindical – Sindicato dos Metalúrgicos x RAV Correntes",
  },
  Consumidor: {
    parties: "Nome do consumidor x Nome do fornecedor",
    roles: "consumidor (quem pede) x fornecedor (quem responde)",
    sample: "Plano de saúde – Maria Silva x Operadora Beta",
  },
  "Direito social e coletivo": {
    parties: "Nome do autor x Nome do réu",
    roles: "autor ou Ministério Público x réu",
    sample: "Direitos Humanos – Ministério Público x Nome do réu",
  },
  "Família e Sucessões": {
    parties: "Nome do requerente x Nome do requerido",
    roles: "requerente (quem pede) x requerido (quem responde)",
    sample: "Divórcio – Ana Lima x Paulo Lima",
  },
  Cível: AUTOR_REU,
  "Imobiliário e registral": {
    parties: "Nome do autor x Nome do réu",
    roles: "autor x réu (condômino, condomínio, possuidor ou proprietário)",
    sample: "Direito Condominial – Maria Silva x Condomínio Aurora",
  },
  Tributário: {
    parties: "Nome do contribuinte x Fazenda Pública",
    roles: "contribuinte x Fazenda Pública (União, Estado ou Município)",
    sample: "Direito Tributário – Oficina Azul x Fazenda Nacional",
  },
  "Direito público": {
    parties: "Nome do autor x Fazenda Pública",
    roles: "autor ou impetrante x Fazenda Pública ou autoridade",
    sample: "Mandado de segurança – Maria Silva x Autoridade coatora",
  },
  "Empresarial e societário": {
    parties: "Nome do autor x Nome da empresa",
    roles: "autor (sócio, credor ou empresa) x empresa, banco ou sociedade",
    sample: "Direito Societário – João Souza x Alfa Ltda.",
  },
  "Digital e tecnologia": {
    parties: "Nome do autor x Nome do réu",
    roles: "autor ou titular x réu, controlador ou plataforma",
    sample: "LGPD – Maria Silva x Empresa Alfa",
  },
  "Ambiental, rural e recursos naturais": {
    parties: "Nome do autor x Nome do réu",
    roles: "autor ou Ministério Público x réu",
    sample: "Direito Ambiental – Ministério Público x Mineradora Beta",
  },
  Saúde: {
    parties: "Nome do paciente x Nome do profissional ou hospital",
    roles: "paciente ou beneficiário x profissional, hospital ou operadora",
    sample: "Direito Médico – Maria Silva x Hospital Central",
  },
  Criminal: {
    parties: "Ministério Público x Nome do acusado",
    roles: "quem acusa x acusado",
    sample: "Defesa criminal – Ministério Público x João Souza",
  },
  Internacional: {
    parties: "Nome do requerente x Nome do requerido",
    roles: "requerente x requerido (ou a União, no migratório)",
    sample: "Direito Migratório – João Souza x União",
  },
  "Transportes e infraestrutura": {
    parties: "Nome do usuário x Nome da empresa",
    roles: "usuário ou autor x empresa, concessionária ou transportador",
    sample: "Direito Aeronáutico – Maria Silva x Companhia Aérea",
  },
  "Outras especialidades": AUTOR_REU,
  Outros: {
    parties: "Nome de quem pede x Nome de quem responde",
    roles: "quem pede x quem responde",
    sample: "Consultoria – Maria Silva x Empresa Alfa",
  },
};

/** Casos em que o polo clássico "A x B" não descreve o feito. */
const TYPE_OVERRIDES: Record<string, PartyNames> = {
  "Inventário judicial": {
    parties: "Espólio de Nome do falecido",
    roles: "o espólio, sem polo x",
    sample: "Inventário judicial – Espólio de Maria Silva",
  },
  "Inventário extrajudicial": {
    parties: "Espólio de Nome do falecido",
    roles: "o espólio, sem polo x",
    sample: "Inventário extrajudicial – Espólio de Maria Silva",
  },
  "Inventários e partilhas": {
    parties: "Espólio de Nome do falecido",
    roles: "o espólio, sem polo x",
    sample: "Inventários e partilhas – Espólio de Maria Silva",
  },
  "Recuperação judicial e extrajudicial": {
    parties: "Nome da empresa recuperanda",
    roles: "a empresa em recuperação, sem polo x",
    sample: "Recuperação judicial – Alfa Ltda.",
  },
  "Mandado de segurança": {
    parties: "Nome do impetrante x Autoridade coatora",
    roles: "impetrante x autoridade coatora",
    sample: "Mandado de segurança – Maria Silva x Autoridade coatora",
  },
  "Proteção de Dados e Privacidade (LGPD)": {
    parties: "Nome do titular x Nome do controlador",
    roles: "titular dos dados x controlador",
    sample: "LGPD – Maria Silva x Empresa Alfa",
  },
};

const FLOW_FORMULAS: Record<string, PartyNames> = {
  trabalhista: FORMULAS.Trabalhista,
  previdenciario: FORMULAS.Previdenciário,
  familia: FORMULAS["Família e Sucessões"],
  civil: FORMULAS.Cível,
  criminal: FORMULAS.Criminal,
};

const NEUTRAL = FORMULAS.Outros;

export function titleSuggestion(
  actionType: string,
  flowArea: string | null | undefined,
): TitleSuggestion {
  const typed = actionType.trim();
  const names =
    TYPE_OVERRIDES[typed] ??
    FORMULAS[actionTypeGroupName(typed) ?? ""] ??
    FLOW_FORMULAS[normalizeArea(flowArea) ?? ""] ??
    NEUTRAL;
  const head = typed || "Tipo da ação";
  return {
    example: `Ex.: ${head} – ${names.parties}`,
    hint: `Padrão sugerido: tipo da ação – ${names.roles}. Ex.: ${
      typed ? `${typed} – ${names.parties}` : names.sample
    }.`,
  };
}
