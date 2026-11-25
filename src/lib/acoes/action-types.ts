/**
 * Modalidades sugeridas para o campo "Tipo da ação". O banco guarda texto
 * livre (até 80 caracteres) — a lista só padroniza a escrita; "Outro tipo"
 * continua aceitando qualquer valor, e ações antigas com tipo fora da lista
 * abrem nesse modo sem perder o que estava salvo.
 *
 * O nome do grupo (`area`) escolhe a fórmula do título
 * (`title-pattern.ts`). Especialidades parecidas ficam juntas para o
 * seletor não repetir a mesma ideia com outro nome.
 */

export interface ActionTypeGroup {
  area: string;
  types: readonly string[];
}

export const ACTION_TYPE_GROUPS: readonly ActionTypeGroup[] = [
  {
    area: "Trabalhista",
    types: [
      "Reclamatória trabalhista",
      "Rescisão indireta",
      "Reconhecimento de vínculo empregatício",
      "Horas extras",
      "Adicional de insalubridade / periculosidade",
      "Acidente de trabalho / doença ocupacional",
      "Assédio moral / sexual no trabalho",
      "Verbas rescisórias",
      "Acordo extrajudicial trabalhista",
      "Defesa trabalhista (reclamada)",
      "Execução trabalhista",
      "Direito do Trabalho",
      "Direito Processual do Trabalho",
      "Compliance trabalhista",
    ],
  },
  {
    area: "Previdenciário",
    types: [
      "Aposentadoria por idade",
      "Aposentadoria por tempo de contribuição",
      "Aposentadoria especial",
      "Aposentadoria por invalidez",
      "Auxílio-doença / incapacidade temporária",
      "Auxílio-acidente",
      "Pensão por morte",
      "BPC / LOAS",
      "Salário-maternidade",
      "Revisão de benefício",
      "Planejamento previdenciário",
      "Direito da Seguridade Social",
      "Direito Assistencial",
    ],
  },
  {
    area: "Direito sindical",
    types: ["Direito Sindical"],
  },
  {
    area: "Consumidor",
    types: [
      "Direito do Consumidor",
      "Negativação indevida",
      "Cobrança indevida / repetição de indébito",
      "Vício ou defeito de produto/serviço",
      "Plano de saúde",
      "Problemas com companhia aérea",
      "Revisão de empréstimo / juros abusivos",
    ],
  },
  {
    area: "Direito social e coletivo",
    types: [
      "Direito Coletivo",
      "Direitos Humanos",
      "Direito da Criança e do Adolescente",
      "Direito da Pessoa Idosa",
      "Direito da Pessoa com Deficiência",
      "Direito Antidiscriminatório",
      "Direito das Mulheres",
      "Direito Indígena",
      "Direito Educacional",
    ],
  },
  {
    area: "Família e Sucessões",
    types: [
      "Direito de Família",
      "Divórcio consensual",
      "Divórcio litigioso",
      "Dissolução de união estável",
      "Reconhecimento de união estável",
      "Direito Matrimonial",
      "Direito das Famílias Homoafetivas",
      "Direito de Família Internacional",
      "Pensão alimentícia",
      "Direito de Alimentos",
      "Revisão / exoneração de alimentos",
      "Execução de alimentos",
      "Guarda",
      "Direito de Guarda e Convivência Familiar",
      "Regulamentação de visitas",
      "Direito da Adoção",
      "Direito de Filiação",
      "Investigação de paternidade",
      "Direito de Tutela e Curatela",
      "Medida protetiva (Lei Maria da Penha)",
      "Direito das Sucessões",
      "Inventário judicial",
      "Inventário extrajudicial",
      "Inventários e partilhas",
      "Testamento",
      "Planejamento sucessório",
      "Direito Patrimonial Familiar",
    ],
  },
  {
    area: "Cível",
    types: [
      "Direito Civil",
      "Direito Contratual",
      "Direito das Obrigações",
      "Direito das Coisas",
      "Direito Patrimonial",
      "Responsabilidade civil",
      "Direito de Vizinhança",
      "Indenização por danos morais",
      "Indenização por danos materiais",
      "Cobrança",
      "Execução de título extrajudicial",
      "Ação monitória",
      "Revisão contratual",
      "Rescisão contratual",
      "Obrigação de fazer",
      "Usucapião",
      "Despejo",
      "Reintegração de posse",
      "Consignação em pagamento",
      "Elaboração de contrato",
      "Juizado Especial Cível",
    ],
  },
  {
    area: "Imobiliário e registral",
    types: [
      "Direito Imobiliário",
      "Direito Condominial",
      "Direito Registral e Notarial",
      "Direito Cartorário",
      "Direito Fundiário",
    ],
  },
  {
    area: "Tributário",
    types: [
      "Direito Tributário",
      "Planejamento tributário",
      "Compliance tributário",
      "Direito Aduaneiro",
      "Direito do Comércio Exterior",
      "Direito Internacional Tributário",
    ],
  },
  {
    area: "Direito público",
    types: [
      "Direito Público",
      "Direito Administrativo",
      "Mandado de segurança",
      "Ação contra o poder público",
      "Direito das Concessões Públicas",
      "Direito das Parcerias Público-Privadas (PPP)",
      "Direito do Saneamento Básico",
      "Direito Disciplinar",
    ],
  },
  {
    area: "Empresarial e societário",
    types: [
      "Direito Empresarial",
      "Direito Comercial",
      "Direito Societário",
      "Direito Corporativo",
      "Direito Concorrencial",
      "Direito Antitruste",
      "Direito do Mercado de Capitais",
      "Direito das Franquias",
      "Direito Bancário",
      "Direito Cambiário",
      "Direito Securitário",
      "Direito Falimentar",
      "Recuperação de créditos",
      "Recuperação judicial e extrajudicial",
      "Arbitragem empresarial",
      "Governança corporativa",
      "Compliance jurídico",
      "Fusões e Aquisições (M&A)",
      "Planejamento patrimonial",
      "Direito das Startups",
      "Direito Empresarial Internacional",
    ],
  },
  {
    area: "Digital e tecnologia",
    types: [
      "Direito Digital",
      "Direito da Tecnologia da Informação",
      "Direito da Inteligência Artificial",
      "Proteção de Dados e Privacidade (LGPD)",
      "Direito da Propriedade Intelectual",
      "Direito Autoral",
      "Direito de Marcas e Patentes",
      "Direito do Comércio Eletrônico",
      "Direito dos Contratos Eletrônicos",
      "Direito das Telecomunicações",
      "Direito das Plataformas Digitais",
      "Direito dos Ativos Digitais e Criptoativos",
      "Direito de Software",
      "Direito dos Jogos Eletrônicos",
      "Direito da Segurança da Informação",
    ],
  },
  {
    area: "Ambiental, rural e recursos naturais",
    types: [
      "Direito Ambiental",
      "Direito Ambiental Internacional",
      "Direito Agrário",
      "Direito do Agronegócio",
      "Direito Florestal",
      "Direito Minerário",
      "Direito Animal",
      "Direito das Águas",
      "Direito da Energia",
      "Direito do Petróleo e Gás",
      "Direito Climático",
      "Direito da Sustentabilidade",
    ],
  },
  {
    area: "Saúde",
    types: [
      "Direito à Saúde",
      "Direito Sanitário",
      "Direito da Saúde Pública",
      "Direito Médico",
      "Direito Hospitalar",
      "Direito Odontológico",
      "Direito Farmacêutico",
      "Direito da Saúde Suplementar",
      "Biodireito",
      "Bioética jurídica",
      "Responsabilidade civil médica",
      "Direito Veterinário",
      "Direito Reprodutivo",
    ],
  },
  {
    area: "Criminal",
    types: [
      "Direito Criminal",
      "Direito Penal Comum",
      "Defesa criminal",
      "Habeas corpus",
      "Pedido de liberdade provisória",
      "Queixa-crime",
      "Assistência de acusação",
      "Execução penal",
      "Direito Penitenciário",
      "Tribunal do Júri",
      "Direito Penal Econômico",
      "Direito Penal Empresarial",
      "Direito Penal Tributário",
      "Direito Penal Ambiental",
      "Direito Penal Militar",
      "Direito Penal Eleitoral",
      "Direito Penal Digital",
      "Direito dos Crimes Cibernéticos",
      "Direito Penal Internacional",
      "Direito Penal Juvenil",
      "Violência doméstica e familiar",
      "Crimes contra a Administração Pública",
    ],
  },
  {
    area: "Internacional",
    types: [
      "Direito Internacional Público",
      "Direito Internacional Privado",
      "Direito Internacional Humanitário",
      "Direito Internacional dos Direitos Humanos",
      "Direito Internacional Econômico",
      "Direito Internacional Comercial",
      "Direito Migratório",
      "Direito de Refugiados",
      "Direito de Nacionalidade e Cidadania",
      "Direito Diplomático e Consular",
      "Direito da Integração Regional",
    ],
  },
  {
    area: "Transportes e infraestrutura",
    types: [
      "Direito Aeronáutico",
      "Direito Aeroespacial",
      "Direito Marítimo",
      "Direito Portuário",
      "Direito Ferroviário",
      "Direito Rodoviário",
      "Direito de Trânsito",
      "Direito dos Transportes",
      "Direito da Logística",
      "Direito da Infraestrutura",
    ],
  },
  {
    area: "Outras especialidades",
    types: [
      "Direito Desportivo",
      "Direito do Entretenimento",
      "Direito da Moda",
      "Direito Cultural",
      "Direito das Artes",
      "Direito Musical",
      "Direito Religioso",
      "Direito Eclesiástico",
      "Direito Canônico",
      "Direito do Terceiro Setor",
      "Direito das Associações e Fundações",
      "Direito Cooperativo",
      "Direito do Turismo",
      "Direito Publicitário",
      "Direito da Comunicação Social",
      "Direito da Imprensa",
    ],
  },
  {
    area: "Outros",
    types: [
      "Consultoria / parecer",
      "Notificação extrajudicial",
      "Mediação / conciliação",
    ],
  },
];

export const ACTION_TYPES: readonly string[] = ACTION_TYPE_GROUPS.flatMap(
  (group) => group.types,
);

/** O tipo salvo é uma das modalidades da lista? (comparação sem espaços extras) */
export function isListedActionType(value: string): boolean {
  const trimmed = value.trim();
  return ACTION_TYPES.includes(trimmed);
}

/** Nome do grupo do seletor, ou nulo se o texto não está na lista. */
export function actionTypeGroupName(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const group = ACTION_TYPE_GROUPS.find((item) => item.types.includes(trimmed));
  return group?.area ?? null;
}
