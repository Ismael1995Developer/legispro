export interface SpecificService {
  id: string;
  title: string;
  description: string;
  parentCategory: string;
  icon: string;
  features: string[];
  href: string;
}

export const specificServices: SpecificService[] = [
  // Direito de Família
  {
    id: "guarda-convivencia",
    title: "Guarda E Convivência De Filhos",
    description:
      "Atuação em ações de guarda e regulamentação de visitas, com foco na proteção da criança e no equilíbrio entre os pais.",
    parentCategory: "familia",
    icon: "/icons/Guarda-compartilhada-paga-pensão.webp",
    features: [
      "Regulamentação de visitas",
      "Guarda compartilhada",
      "Proteção dos direitos da criança",
      "Equilíbrio entre os pais",
    ],
    href: "/servicos/familia/guarda-convivencia",
  },
  {
    id: "regulamentacao-visitas",
    title: "Regulamentação De Visitas",
    description:
      "Assessoria jurídica em acordos ou ações para organizar a convivência familiar entre pais e filhos após a separação.",
    parentCategory: "familia",
    icon: "/icons/Regulamentação de Visitas.webp",
    features: [
      "Acordos de convivência",
      "Regulamentação judicial",
      "Organização familiar",
      "Pós-separação",
    ],
    href: "/servicos/familia/regulamentacao-visitas",
  },
  {
    id: "divorcio-consensual-litigioso",
    title: "Divórcio Consensual Ou Litigioso",
    description:
      "Assessoria completa em divórcios consensuais ou litigiosos, com orientação sobre partilha, guarda e pensão.",
    parentCategory: "familia",
    icon: "/icons/Divórcio Consensual.webp",
    features: [
      "Divórcio consensual",
      "Divórcio litigioso",
      "Partilha de bens",
      "Pensão alimentícia",
    ],
    href: "/servicos/familia/divorcio",
  },

  // Direito Cível
  {
    id: "cobranca-dividas",
    title: "Cobrança De Dívidas",
    description:
      "Atuação em ações judiciais ou extrajudiciais para recuperação de valores devidos, com estratégias seguras e base contratual.",
    parentCategory: "civel",
    icon: "/icons/Cobrança e divida.webp",
    features: [
      "Ações judiciais",
      "Ações extrajudiciais",
      "Recuperação de valores",
      "Estratégias seguras",
    ],
    href: "/servicos/civel/cobranca-dividas",
  },
  {
    id: "indenizacao-danos",
    title: "Indenização Por Danos Morais E Materiais",
    description:
      "Ação de reparação por prejuízos financeiros ou ofensas à honra, imagem ou dignidade causadas por terceiros.",
    parentCategory: "civel",
    icon: "/icons/Indenização-por-Danos-Morais-e-Materiais.webp",
    features: [
      "Danos morais",
      "Danos materiais",
      "Reparação de prejuízos",
      "Proteção da honra",
    ],
    href: "/servicos/civel/indenizacao-danos",
  },
  {
    id: "negativacao-indevida",
    title: "Negativação Indevida (SPC/Serasa)",
    description:
      "Ação para exclusão do nome indevidamente incluído em cadastros de inadimplentes, com possibilidade de indenização.",
    parentCategory: "civel",
    icon: "/icons/Negativação-Indevida-SPC-Serasa.webp",
    features: [
      "Exclusão de cadastros",
      "SPC e Serasa",
      "Indenização",
      "Proteção do nome",
    ],
    href: "/servicos/civel/negativacao-indevida",
  },

  // Direito do Trabalho
  {
    id: "elaboracao-rescisao-contratual",
    title: "Elaboração E Rescisão Contratual",
    description:
      "Assessoria jurídica na criação de contratos personalizados e na rescisão segura de acordos firmados, prevenindo conflitos e protegendo direitos das partes envolvidas.",
    parentCategory: "trabalho",
    icon: "/icons/Elaboração-e-Rescisão-Contratual.webp",
    features: [
      "Contratos personalizados",
      "Rescisão segura",
      "Prevenção de conflitos",
      "Proteção de direitos",
    ],
    href: "/servicos/trabalho/elaboracao-rescisao-contratual",
  },
  {
    id: "verbas-rescisorias",
    title: "Verbas Rescisórias",
    description:
      "Reclamações relacionadas ao não pagamento de direitos no momento da demissão, como saldo de salário, férias, 13°, FGTS e aviso-prévio.",
    parentCategory: "trabalho",
    icon: "/icons/Verbas Rescisórias.webp",
    features: [
      "Saldo de salário",
      "Férias proporcionais",
      "13º salário",
      "FGTS e aviso-prévio",
    ],
    href: "/servicos/trabalho/verbas-rescisorias",
  },
  {
    id: "assedio-moral-sexual",
    title: "Assédio Moral E Sexual",
    description:
      "Atuação em ações que envolvem humilhações, constrangimentos ou abusos no ambiente de trabalho, com pedido de indenização e medidas protetivas.",
    parentCategory: "trabalho",
    icon: "/icons/Assédio-Moral-e-Sexual.webp",
    features: [
      "Assédio moral",
      "Assédio sexual",
      "Indenização",
      "Medidas protetivas",
    ],
    href: "/servicos/trabalho/assedio-moral-sexual",
  },
  {
    id: "acidente-trabalho-doenca-ocupacional",
    title: "Acidente De Trabalho E Doença Ocupacional",
    description:
      "Atuação em ações de reparação de danos físicos, psicológicos ou financeiros decorrentes de atividades laborais.",
    parentCategory: "trabalho",
    icon: "/icons/Acidente de Trabalho e Doença Ocupacional.webp",
    features: [
      "Acidentes de trabalho",
      "Doenças ocupacionais",
      "Reparação de danos",
      "Benefícios previdenciários",
    ],
    href: "/servicos/trabalho/acidente-trabalho",
  },
  {
    id: "consultoria-trabalhista-empresas",
    title: "Consultoria Trabalhista Para Empresas",
    description:
      "Orientação preventiva para empregadores e gestores em questões de RH, contratos e prevenção de passivos trabalhistas.",
    parentCategory: "trabalho",
    icon: "/icons/Consultoria-Trabalhista-para-Empresas.webp",
    features: [
      "Orientação preventiva",
      "Gestão de RH",
      "Contratos trabalhistas",
      "Prevenção de passivos",
    ],
    href: "/servicos/trabalho/consultoria-empresas",
  },

  // Direito Previdenciário
  {
    id: "aposentadorias",
    title: "Aposentadorias",
    description:
      "Assessoria completa para segurados do INSS que buscam aposentadoria por tempo de contribuição, idade, invalidez, especial ou rural.",
    parentCategory: "previdenciario",
    icon: "/icons/aposentadoria.webp",
    features: [
      "Aposentadoria por idade",
      "Aposentadoria por tempo",
      "Aposentadoria especial",
      "Aposentadoria rural",
    ],
    href: "/servicos/previdenciario/aposentadorias",
  },
  {
    id: "auxilio-incapacidade-temporaria",
    title: "Auxílio Por Incapacidade Temporária (Antigo Auxílio-Doença)",
    description:
      "Solicitação ou reestabelecimento de benefício para segurados temporariamente afastados por motivo de saúde ou acidente.",
    parentCategory: "previdenciario",
    icon: "/icons/Auxílio-por-Incapacidade-Temporária-_antigo-Auxílio-Doença.webp",
    features: [
      "Auxílio-doença",
      "Incapacidade temporária",
      "Afastamento por saúde",
      "Reestabelecimento",
    ],
    href: "/servicos/previdenciario/auxilio-doenca",
  },
  {
    id: "beneficio-prestacao-continuada",
    title: "Benefício De Prestação Continuada (BPC/LOAS)",
    description:
      "Assessoria para acesso ao benefício assistencial destinado a idosos e pessoas com deficiência em situação de vulnerabilidade social.",
    parentCategory: "previdenciario",
    icon: "/icons/Benefício-de-Prestação-Continuada-BPC-LOAS.webp",
    features: [
      "BPC/LOAS",
      "Benefício assistencial",
      "Idosos e deficientes",
      "Vulnerabilidade social",
    ],
    href: "/servicos/previdenciario/bpc-loas",
  },
  {
    id: "acao-judicial-contra-inss",
    title: "Ação Judicial Contra O INSS",
    description:
      "Atuação em processos judiciais contra o INSS para garantir direitos previdenciários negados ou em atraso.",
    parentCategory: "previdenciario",
    icon: "/icons/ação-contra-o-inss.webp",
    features: [
      "Processos contra INSS",
      "Direitos negados",
      "Benefícios em atraso",
      "Revisão administrativa",
    ],
    href: "/servicos/previdenciario/acao-contra-inss",
  },

  // Direito Penal/Criminal
  {
    id: "defesa-criminal",
    title: "Defesa Criminal",
    description:
      "Defesa especializada em processos criminais, inquéritos policiais e execução penal, garantindo os direitos fundamentais do cliente.",
    parentCategory: "penal",
    icon: "/icons/Defesa.webp",
    features: [
      "Defesa em inquéritos",
      "Processos criminais",
      "Execução penal",
      "Direitos fundamentais",
    ],
    href: "/servicos/penal/defesa-criminal",
  },
  {
    id: "habeas-corpus",
    title: "Habeas Corpus",
    description:
      "Remédio constitucional para proteção da liberdade de locomoção em casos de prisão ilegal ou ameaça de prisão.",
    parentCategory: "penal",
    icon: "/icons/Pedido-de-liberdade.webp",
    features: [
      "Proteção da liberdade",
      "Prisão ilegal",
      "Ameaça de prisão",
      "Remédio constitucional",
    ],
    href: "/servicos/penal/habeas-corpus",
  },
  {
    id: "medidas-protetivas",
    title: "Medidas Protetivas",
    description:
      "Solicitação e acompanhamento de medidas protetivas para vítimas de violência doméstica e familiar.",
    parentCategory: "penal",
    icon: "/icons/medidas-protetivas.webp",
    features: [
      "Violência doméstica",
      "Proteção da vítima",
      "Lei Maria da Penha",
      "Segurança familiar",
    ],
    href: "/servicos/penal/medidas-protetivas",
  },
  {
    id: "execucao-penal",
    title: "Execução Penal",
    description:
      "Acompanhamento e defesa em todas as fases da execução da pena, garantindo direitos do preso e cumprimento da legislação.",
    parentCategory: "penal",
    icon: "/icons/Execução-penal.webp",
    features: [
      "Execução da pena",
      "Direitos do preso",
      "Progressão de regime",
      "Sursis e livramento",
    ],
    href: "/servicos/penal/execucao-penal",
  },
];

export const getServicesByCategory = (category: string): SpecificService[] => {
  return specificServices.filter(
    (service) => service.parentCategory === category,
  );
};

export const getAllSpecificServices = (): SpecificService[] => {
  return specificServices;
};
