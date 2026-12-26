import type { PublicPage } from "@/lib/landing/public-pages";

/**
 * Textos das páginas de entrada da busca. Mesma regra da landing: só o que o
 * produto faz hoje. O sistema nunca cria prazo sozinho; quem confere e
 * registra é o advogado. Preço não entra aqui: vem da oferta.
 */
export interface FeaturePageContent {
  path: Exclude<PublicPage, "/">;
  breadcrumb: string;
  /** `<title>`, até 60 caracteres. */
  seoTitle: string;
  /** Meta description, até 160 caracteres. */
  description: string;
  h1: string;
  lead: string;
  /** Mostra em quais planos entra o monitoramento pela OAB. */
  showOab: boolean;
  problem: { title: string; items: readonly string[] };
  steps: {
    title: string;
    items: readonly { title: string; text: string }[];
  };
  benefits: {
    title: string;
    items: readonly { title: string; text: string }[];
  };
  notice?: string;
  faq: readonly { q: string; a: string }[];
}

export const OAB_PAGE: FeaturePageContent = {
  path: "/funcionalidades/monitoramento-publicacoes-oab",
  breadcrumb: "Monitoramento de publicações pela OAB",
  seoTitle: "Monitoramento de Publicações pela OAB (DJEN) | LegisPro",
  description:
    "Receba no LegisPro as publicações do DJEN ligadas à sua OAB, confira cada uma e registre o prazo no processo, com responsável e lembrete.",
  h1: "Monitoramento de publicações pela OAB",
  lead: "Informe sua OAB e a UF. O LegisPro consulta as fontes oficiais disponíveis, como o DJEN, e reúne publicações, intimações e comunicações judiciais em uma caixa só, para você conferir e agir.",
  showOab: true,
  problem: {
    title: "Procurar publicação todo dia toma tempo e deixa brechas",
    items: [
      "Abrir o diário, buscar pelo nome e repetir tudo no dia seguinte",
      "Copiar número, órgão e classe para a planilha",
      "Descobrir tarde que a publicação ficou no e-mail de outra pessoa",
    ],
  },
  steps: {
    title: "Da publicação ao prazo registrado",
    items: [
      {
        title: "Informe a OAB e a UF",
        text: "Você cadastra as inscrições que o escritório acompanha.",
      },
      {
        title: "A publicação chega na caixa",
        text: "O que as fontes trazem para a sua OAB aparece na lista do escritório, para conferência.",
      },
      {
        title: "Ela se liga ao processo",
        text: "O vínculo é pelo número CNJ. Se o processo ainda não existe, a publicação pode sugerir número, UF, órgão e classe.",
      },
      {
        title: "Você confere e registra o prazo",
        text: "A data é definida por quem analisa o caso. Depois, o prazo ganha responsável e entra na agenda.",
      },
    ],
  },
  benefits: {
    title: "O que muda na rotina",
    items: [
      {
        title: "Menos busca manual",
        text: "As publicações da sua OAB ficam em um lugar só.",
      },
      {
        title: "Menos digitação",
        text: "Parte do cadastro do processo já vem sugerida.",
      },
      {
        title: "Nada solto",
        text: "Cada publicação tem situação e fica ligada ao processo certo.",
      },
    ],
  },
  notice:
    "A cobertura e a atualização dependem das fontes oficiais disponíveis e do plano contratado, e não substituem a conferência profissional. O advogado continua responsável por verificar as publicações e os prazos.",
  faq: [
    {
      q: "O que é o DJEN?",
      a: "É o Diário de Justiça Eletrônico Nacional, onde são publicadas comunicações processuais dos tribunais. O LegisPro consulta as publicações disponíveis para a OAB e a UF que você informar.",
    },
    {
      q: "O sistema calcula o prazo sozinho?",
      a: "Não. A publicação chega para conferência, e o advogado define a data. Assim, a análise do prazo continua com quem responde pelo caso.",
    },
    {
      q: "Posso acompanhar mais de uma OAB?",
      a: "Sim, conforme o plano. Também é possível contratar OABs adicionais. Os valores atuais estão na tabela de planos.",
    },
  ],
};

export const DEADLINES_PAGE: FeaturePageContent = {
  path: "/funcionalidades/controle-de-prazos-juridicos",
  breadcrumb: "Controle de prazos jurídicos",
  seoTitle: "Controle de Prazos Jurídicos sem Planilhas | LegisPro",
  description:
    "Agenda jurídica com prazos, audiências e lembretes ligados ao processo e ao responsável. Troque a planilha por um controle que a equipe toda vê.",
  h1: "Controle de prazos jurídicos sem planilhas",
  lead: "Prazos, audiências e compromissos em uma agenda ligada ao processo. Cada prazo tem data, prioridade e responsável, e a equipe sabe o que vem primeiro.",
  showOab: false,
  problem: {
    title: "A planilha não avisa ninguém",
    items: [
      "Uma linha apagada sem querer, e o prazo some",
      "Cada pessoa com a sua versão do arquivo",
      "O prazo em um lugar, o processo em outro e o documento no e-mail",
    ],
  },
  steps: {
    title: "Como funciona no LegisPro",
    items: [
      {
        title: "Registre o prazo no processo",
        text: "Título, data, prioridade e responsável, na ficha do próprio processo.",
      },
      {
        title: "Veja tudo na agenda",
        text: "Prazos, audiências e compromissos aparecem juntos no calendário do escritório.",
      },
      {
        title: "Receba lembretes",
        text: "Configure avisos para a equipe se preparar antes da data.",
      },
      {
        title: "Conclua e siga",
        text: "O prazo cumprido sai da lista de pendências e continua no histórico do processo.",
      },
    ],
  },
  benefits: {
    title: "Mais segurança contra perda de prazo",
    items: [
      {
        title: "Prioridade à vista",
        text: "O painel mostra os prazos próximos e as audiências do dia.",
      },
      {
        title: "Responsável definido",
        text: "Cada prazo tem dono, e o escritório acompanha.",
      },
      {
        title: "Contexto junto",
        text: "Cliente, documentos e tarefas ficam no mesmo processo do prazo.",
      },
    ],
  },
  notice:
    "O LegisPro organiza e lembra. A contagem e a conferência do prazo processual continuam sob responsabilidade do advogado.",
  faq: [
    {
      q: "Posso trazer meus dados da planilha?",
      a: "Você importa clientes por planilha. Para o restante, fale com o atendimento: avaliamos com você por onde começar.",
    },
    {
      q: "Os prazos vêm das publicações?",
      a: "Com o monitoramento pela OAB ativo, a publicação chega para conferência ligada ao processo. O prazo é registrado por você, depois da análise.",
    },
    {
      q: "Funciona no celular?",
      a: "Sim. O LegisPro abre no navegador do computador ou do celular, sem instalar nada.",
    },
  ],
};

export const SOLO_PAGE: FeaturePageContent = {
  path: "/para-advogados-autonomos",
  breadcrumb: "Para advogados autônomos",
  seoTitle: "Software Jurídico para Advogado Autônomo | LegisPro",
  description:
    "Para quem advoga por conta própria: processos, prazos, clientes, documentos e honorários em um só lugar, sem planilhas espalhadas.",
  h1: "Software jurídico para advogados autônomos",
  lead: "Quem advoga por conta própria atende, peticiona, cobra e ainda cuida da agenda. O LegisPro junta processos, prazos, clientes e honorários em um painel só, para sobrar tempo para advogar.",
  showOab: true,
  problem: {
    title: "Quando o escritório é você, tudo depende da sua memória",
    items: [
      "Planilha de processos, agenda no celular e documentos no e-mail",
      "Honorários combinados que ninguém lembra de cobrar",
      "Noites organizando o que podia estar pronto",
    ],
  },
  steps: {
    title: "Comece aos poucos",
    items: [
      {
        title: "Crie a conta",
        text: "O cadastro não pede cartão e não gera cobrança.",
      },
      {
        title: "Traga seus clientes",
        text: "Importe por planilha ou cadastre conforme atende.",
      },
      {
        title: "Organize os processos ativos",
        text: "Comece pelos que têm prazo ou audiência chegando.",
      },
      {
        title: "Registre os honorários",
        text: "Veja o que há para receber e o que já entrou.",
      },
    ],
  },
  benefits: {
    title: "Feito para caber na sua rotina",
    items: [
      {
        title: "Dia organizado",
        text: "Prazos, audiências e compromissos em uma agenda ligada aos processos.",
      },
      {
        title: "Honorários sob controle",
        text: "Contas a receber, despesas e resultado do período em um painel.",
      },
      {
        title: "Cresce com você",
        text: "Quando vier sócio ou estagiário, adicione usuários com permissões por cargo.",
      },
    ],
  },
  faq: [
    {
      q: "Vale a pena para quem tem poucos processos?",
      a: "O plano de entrada foi pensado para quem advoga sozinho. Compare os limites na tabela de planos e veja se cabe na sua rotina.",
    },
    {
      q: "Estou começando na advocacia. É difícil de usar?",
      a: "O LegisPro abre no navegador, sem instalar nada. Se travar em algum ponto, você fala com uma pessoa pelo WhatsApp.",
    },
    {
      q: "Preciso assinar por um ano?",
      a: "Não. Você escolhe pagar por mês ou por ano, sem fidelidade, e cancela na própria conta sem multa.",
    },
  ],
};

export const FEATURE_PAGES = [OAB_PAGE, DEADLINES_PAGE, SOLO_PAGE] as const;
