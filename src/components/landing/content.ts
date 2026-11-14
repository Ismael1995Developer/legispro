/**
 * Textos da landing do Legispro (Feature-032.2). Só afirma o que o produto faz
 * hoje: nada de "tempo real", "todos os tribunais" ou contagem automática de
 * prazo. Preço e limites NÃO ficam aqui: vêm da oferta (`lib/landing/offer`).
 */

/**
 * Frase canônica do produto (SEO/GEO): a MESMA na meta description, na
 * descrição do JSON-LD, na citação do /llms.txt e na 1ª resposta do FAQ.
 * Um teste trava a igualdade.
 */
export const CANONICAL_SENTENCE =
  "O LegisPro é um software de gestão jurídica para advogados e escritórios, que organiza processos, clientes, prazos, documentos e finanças em um só lugar.";

export const SEO_TITLE =
  "LegisPro | Software Jurídico para Escritórios de Advocacia";

export const HERO = {
  title:
    "Sua advocacia mais organizada. Seu tempo dedicado ao que realmente importa.",
  subtitle:
    "Gerencie processos, acompanhe movimentações, organize prazos, clientes, documentos e finanças em um único lugar. Mais controle para sua rotina jurídica, com menos trabalho administrativo.",
  areas: [
    "Processos",
    "Agenda e prazos",
    "Clientes",
    "Documentos",
    "Financeiro",
  ],
} as const;

export const PROBLEMS = {
  title:
    "Seu escritório não precisa depender de planilhas, anotações e vários sistemas.",
  items: [
    {
      title: "Processos espalhados",
      text: "Cada processo num controle diferente, difícil de achar na hora que precisa.",
    },
    {
      title: "Movimentações sem acompanhamento",
      text: "Novidades que dependem de lembrar de consultar, processo por processo.",
    },
    {
      title: "Prazos e tarefas dispersos",
      text: "Compromissos em agendas, mensagens e papéis, sem uma visão única.",
    },
    {
      title: "Documentos em vários lugares",
      text: "Arquivos em pastas, e-mails e celulares, longe do processo a que pertencem.",
    },
    {
      title: "Honorários sem visibilidade",
      text: "O que entrou, o que falta receber e o que cada processo custou, no escuro.",
    },
    {
      title: "Tempo demais no administrativo",
      text: "Horas que deveriam ir para o cliente se perdem em controles manuais.",
    },
  ],
  closing:
    "O LegisPro reúne as informações essenciais da sua rotina em uma plataforma simples e organizada.",
} as const;

export const FEATURES = {
  title: "Tudo o que a rotina do escritório precisa, num só painel",
  items: [
    {
      title: "Gestão de processos",
      points: [
        "Cadastro e acompanhamento processual",
        "Situação do processo, com prazos e audiências ligados",
        "Ações do escritório organizadas em etapas, em quadro",
        "Documentos, tarefas e clientes ligados ao processo",
      ],
    },
    {
      title: "Acompanhamento de publicações",
      points: [
        "Integração com o SIJ",
        "Publicações que citam a OAB dos advogados do escritório",
        "Histórico de sincronizações",
        "Novidades ligadas ao processo",
      ],
    },
    {
      title: "Agenda e prazos",
      points: [
        "Compromissos e audiências",
        "Prazos cadastrados e acompanhados",
        "Tarefas por responsável",
        "Lembretes das pendências",
      ],
    },
    {
      title: "Gestão de clientes",
      points: [
        "Cadastro e dados de contato",
        "Histórico de atendimentos",
        "Clientes ligados aos processos",
        "Importação de planilhas",
      ],
    },
    {
      title: "Documentos jurídicos",
      points: [
        "Envio e organização de arquivos",
        "Vínculo com clientes e processos",
        "Modelos de documentos",
      ],
    },
    {
      title: "Gestão financeira",
      points: [
        "Honorários e acordos",
        "Contas a pagar e a receber",
        "Despesas ligadas aos processos",
        "Acompanhamento financeiro",
      ],
    },
  ],
} as const;

export const MONITORING = {
  title:
    "Seus processos organizados. As movimentações reunidas em um só lugar.",
  subtitle:
    "Com a integração processual disponível no seu plano, o LegisPro ajuda você a acompanhar as atualizações dos seus processos e manter sua rotina jurídica organizada.",
  bullets: [
    "Caixa de publicações recebidas, com o número do processo e a data",
    "Publicações ligadas ao processo pelo número CNJ",
    "Triagem das publicações pela equipe do escritório",
    "Data e situação da última sincronização, com o histórico das execuções",
  ],
  notice:
    "A cobertura e a atualização dependem da integração com o SIJ e do plano contratado, e não substituem a conferência profissional. O advogado continua responsável por verificar as informações e os prazos processuais.",
  mockLabel: "Demonstração ilustrativa, com dados fictícios",
} as const;

export const STEPS = {
  title: "Como funciona",
  items: [
    {
      title: "Organize seu escritório",
      text: "Cadastre clientes, processos e as informações essenciais.",
    },
    {
      title: "Centralize seu acompanhamento",
      text: "Reúna tarefas, documentos, movimentações e compromissos.",
    },
    {
      title: "Ganhe produtividade",
      text: "Acompanhe sua rotina jurídica com mais controle e visibilidade.",
    },
  ],
} as const;

export const PLANS = {
  title: "Escolha o plano do seu escritório",
  subtitle:
    "Preços e limites atualizados diretamente da nossa gestão de planos.",
  tagline: {
    free: "Para quem advoga sozinho",
    plus: "Para pequenos escritórios",
    premium: "Para escritórios em crescimento",
  },
} as const;

export const ADDONS = {
  title: "Seu escritório cresce. O LegisPro acompanha.",
  text: "Quando precisar de mais, é possível contratar recursos adicionais ao seu plano.",
  concept: [
    "Usuários adicionais",
    "Mais processos",
    "Mais armazenamento",
    "Módulos de produtividade",
  ],
} as const;

export const FAQ = [
  {
    q: "O que é o LegisPro?",
    a: CANONICAL_SENTENCE,
  },
  {
    q: "O LegisPro é indicado para advogados autônomos?",
    a: "Sim. Há planos para quem advoga sozinho e para pequenos escritórios, com número de usuários, processos e armazenamento definidos em cada plano.",
  },
  {
    q: "Posso cadastrar meus processos e clientes?",
    a: "Sim. Você cadastra clientes e processos no painel e também pode importar dados por planilha do Excel.",
  },
  {
    q: "Como funciona o acompanhamento das movimentações?",
    a: "O LegisPro se integra ao SIJ e traz as publicações que citam a OAB dos advogados cadastrados no escritório, ligando-as aos processos pelo número CNJ. A cobertura depende do serviço de integração e não substitui a conferência do advogado.",
  },
  {
    q: "Todos os planos incluem monitoramento automático?",
    a: "Depende do plano. Veja nos cartões de planos o que cada um inclui: o acompanhamento de publicações faz parte do módulo de Processos.",
  },
  {
    q: "Posso contratar mais usuários?",
    a: "Cada plano define um número de usuários. Recursos adicionais, quando disponíveis, aparecem na seção de recursos adicionais; você também pode migrar para um plano maior.",
  },
  {
    q: "Como funciona o armazenamento de documentos?",
    a: "Cada plano define a capacidade de armazenamento de documentos, informada em GB no cartão do plano. Os arquivos ficam vinculados ao cliente ou ao processo.",
  },
  {
    q: "Posso mudar de plano?",
    a: "Sim. A mudança de plano vale a partir do próximo período de cobrança.",
  },
  {
    q: "Existe contratação mensal e anual?",
    a: "Quando o plano publica os dois valores, você escolhe entre mensal e anual na seção de planos, e o anual mostra a economia em relação a doze mensalidades.",
  },
  {
    q: "Como funciona a segurança dos dados?",
    a: "Os dados de cada escritório ficam separados dos demais, o acesso é por login com senha e cada usuário só vê o que o seu cargo permite. A senha provisória exige troca no primeiro acesso.",
  },
  {
    q: "Como faço para começar?",
    a: "Escolha o plano, informe os dados do cadastro e conclua a assinatura. O acesso ao LegisPro é liberado conforme a situação da sua assinatura.",
  },
] as const;

export const FINAL_CTA = {
  title: "Mais organização para sua advocacia. Mais tempo para seus clientes.",
  text: "Centralize a gestão do seu escritório e tenha uma visão mais clara dos processos, compromissos, documentos e resultados.",
} as const;
