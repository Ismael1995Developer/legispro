/**
 * Textos da landing do Legispro. Só afirma o que o produto faz hoje:
 * nada de "tempo real", "todos os tribunais" ou contagem automática de prazo.
 * Preço e limites NÃO ficam aqui: vêm da oferta (`lib/landing/offer`).
 */

/**
 * Frase canônica do produto (SEO/GEO): a MESMA na meta description, na
 * descrição do JSON-LD e na citação do /llms.txt.
 * Um teste trava a igualdade.
 */
export const CANONICAL_SENTENCE =
  "O LegisPro é um software de gestão jurídica para advogados e escritórios, que organiza processos, clientes, prazos, documentos e finanças em um só lugar.";

export const SEO_TITLE =
  "LegisPro | Software Jurídico para Escritórios de Advocacia";

export const HERO = {
  eyebrow: "Tecnologia para uma advocacia mais eficiente",
  title: "Menos cadastros. Mais tempo para advogar.",
  lead: "Seus processos conectados à sua rotina jurídica.",
  subtitle:
    "Ative o monitoramento processual e organize as informações disponíveis dos seus processos, em uma plataforma que conecta clientes, prazos, documentos e finanças.",
  text: "O LegisPro reúne sua rotina jurídica em um único ambiente, reduzindo tarefas administrativas e permitindo que você dedique mais tempo à advocacia.",
  primary: "Conhecer os planos",
  secondary: "Ver em funcionamento",
} as const;

export const HERO_DEMO = {
  title: "Monitoramento processual",
  sync: "Última sincronização concluída",
  status: "Ativo",
  stats: [
    { value: "84", label: "Processos localizados" },
    { value: "12", label: "Novas movimentações" },
    { value: "76", label: "Dados importados" },
  ],
  rows: [
    { title: "Processo 000XXXX-01", detail: "Informações importadas" },
    { title: "Processo 000XXXX-02", detail: "Nova movimentação" },
    { title: "Processo 000XXXX-03", detail: "Aguardando conferência" },
  ],
} as const;

/** Campos que a publicação realmente sugere no cadastro. Sem cliente automático. */
export const IMPORT_FIELDS = [
  "Número CNJ, quando tem 20 dígitos",
  "UF sugerida a partir do número",
  "Área trabalhista, quando o número indica a justiça do trabalho",
  "Órgão",
  "Classe processual",
] as const;

export const MONITORING = {
  title:
    "Seus processos já existem. Por que começar todos os cadastros do zero?",
  subtitle:
    "Com o monitoramento ativo, o LegisPro consulta as publicações disponíveis, sugere os campos que elas trazem e centraliza as movimentações para o escritório conferir.",
  fieldsTitle: "O que a publicação pode sugerir",
  fieldsNote:
    "O cliente continua sendo escolhido por você. Valor da causa, assunto, polos e comarca não entram prontos no cadastro.",
  notice:
    "A cobertura e a atualização dependem da integração com o SIJ e do plano contratado, e não substituem a conferência profissional. O advogado continua responsável por verificar as informações e os prazos processuais.",
  mockLabel: "Demonstração ilustrativa, com dados fictícios",
  repeat: "Repetir demonstração",
} as const;

export const DEMO_STEPS = [
  {
    title: "Ative o monitoramento",
    text: "Informe a OAB e a UF dos advogados do escritório.",
    sample: "OAB 000000 · UF RS",
  },
  {
    title: "Consulte as fontes disponíveis",
    text: "O sistema busca as publicações ligadas a essa identificação.",
    sample: "Consulta ilustrativa em andamento",
  },
  {
    title: "Veja os campos disponíveis",
    text: "Número, UF, órgão e classe aparecem para conferência. O cliente é escolhido na hora.",
    sample: "CNJ 0000000-00.0000.0.00.0000 · Órgão exemplo · Classe exemplo",
  },
  {
    title: "Organize no processo",
    text: "A publicação se liga ao processo pelo número CNJ, dentro da gestão do escritório.",
    sample: "Vinculada ao processo de exemplo",
  },
  {
    title: "Acompanhe o que chegar",
    text: "Novas publicações entram na caixa do escritório.",
    sample: "1 publicação nova para conferir",
  },
  {
    title: "Confira e siga",
    text: "Você revisa, completa o que faltar e organiza a próxima atividade.",
    sample: "Pronta para revisão",
  },
] as const;

export const MODULES = [
  {
    id: "dashboard",
    title: "Dashboard",
    text: "Uma leitura do escritório: processos, prazos, clientes e o financeiro do período.",
    points: [
      "Processos em andamento",
      "Prazos e audiências do dia",
      "Clientes novos no período",
      "Receitas, a receber e a pagar",
    ],
    mock: ["12 processos ativos", "3 prazos próximos", "R$ ··· a receber"],
  },
  {
    id: "monitoramento",
    title: "Monitoramento",
    text: "Publicações da identificação profissional, com histórico da sincronização.",
    points: [
      "OAB e UF do escritório",
      "Caixa de publicações",
      "Situação da última sincronização",
      "Ligação pelo número CNJ",
    ],
    mock: [
      "Sincronização concluída",
      "Publicação nova",
      "Aguardando conferência",
    ],
  },
  {
    id: "processos",
    title: "Processos",
    text: "Ficha do processo com prazos, audiências, documentos e o cliente vinculado.",
    points: [
      "Dados do processo",
      "Prazos e audiências",
      "Documentos e tarefas",
      "Cliente vinculado",
    ],
    mock: ["Em andamento", "Audiência agendada", "Documento anexado"],
  },
  {
    id: "clientes",
    title: "Clientes",
    text: "Cadastro, atendimentos, processos e a importação de planilha.",
    points: [
      "Cadastro e contato",
      "Processos do cliente",
      "Histórico de atendimentos",
      "Importação de planilha",
    ],
    mock: ["Cliente exemplo", "2 processos", "Atendimento registrado"],
  },
  {
    id: "acoes",
    title: "Ações e tarefas",
    text: "O trabalho do escritório em etapas, no quadro que você organiza.",
    points: [
      "Quadro por etapas",
      "Etapas do fluxo",
      "Responsável e prazo",
      "Prioridade da atividade",
    ],
    mock: ["Nova", "Em andamento", "Concluída"],
  },
  {
    id: "agenda",
    title: "Agenda",
    text: "Audiências, prazos, compromissos e lembretes na rotina do escritório.",
    points: ["Audiências", "Prazos cadastrados", "Compromissos", "Lembretes"],
    mock: ["Audiência 09h", "Prazo da semana", "Lembrete"],
  },
  {
    id: "documentos",
    title: "Documentos",
    text: "Arquivos e modelos ligados ao cliente ou ao processo.",
    points: [
      "Arquivos do processo",
      "Arquivos do cliente",
      "Modelos de documento",
      "Geração a partir do modelo",
    ],
    mock: ["Procuração", "Contrato", "Modelo"],
  },
  {
    id: "financeiro",
    title: "Financeiro",
    text: "Honorários, contas e despesas ligadas à operação do escritório.",
    points: [
      "Contas a receber e a pagar",
      "Honorários",
      "Despesas do processo",
      "Resultado do período",
    ],
    mock: ["A receber", "A pagar", "Recebido"],
  },
  {
    id: "acordos",
    title: "Acordos",
    text: "Acordo com parcelas ligadas ao financeiro.",
    points: [
      "Parcelas do acordo",
      "Vínculo com o processo",
      "Recebimento da parcela",
    ],
    mock: ["3 parcelas", "1 em aberto", "Processo vinculado"],
  },
  {
    id: "atendimento",
    title: "Atendimento",
    text: "Do primeiro contato ao cliente, com o caso registrado.",
    points: [
      "Registro do atendimento",
      "Cliente do caso",
      "Caminho até o processo",
    ],
    mock: ["Novo atendimento", "Cliente exemplo", "Caso aberto"],
  },
] as const;

export const BENTO = {
  title: "O escritório em uma plataforma",
  lead: "Monitoramento, gestão e rotina no mesmo lugar.",
} as const;

export const COMPARE = {
  title: "Menos controle espalhado. Mais rotina no mesmo lugar.",
  beforeTitle: "Antes",
  afterTitle: "Com o LegisPro",
  before: [
    "Consultas manuais, processo por processo",
    "Cadastros repetidos",
    "Planilhas e arquivos soltos",
    "Financeiro difícil de enxergar",
    "Atividades em vários lugares",
  ],
  after: [
    "Publicações centralizadas",
    "Campos sugeridos a partir do que a publicação traz",
    "Clientes, documentos e prazos no processo",
    "Financeiro do escritório à vista",
    "Etapas do trabalho no quadro",
  ],
} as const;

export const STEPS = {
  title: "Como começar",
  items: [
    {
      title: "Escolha o plano",
      text: "Os preços e os limites vêm da gestão de planos, na hora.",
    },
    {
      title: "Configure o escritório",
      text: "Dados do escritório, usuários e as áreas em que você atua.",
    },
    {
      title: "Ative o monitoramento",
      text: "OAB e UF dos advogados, quando o plano inclui o acompanhamento.",
    },
    {
      title: "Revise o que chegou",
      text: "Confira a publicação e complete o processo com o cliente certo.",
    },
    {
      title: "Organize a rotina",
      text: "Prazos, documentos, tarefas e o financeiro no mesmo escritório.",
    },
    {
      title: "Acompanhe o dia",
      text: "Painel, agenda e a caixa de publicações para a conferência.",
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

export const SECURITY = {
  title: "Cada escritório no seu espaço",
  items: [
    {
      title: "Acesso por login",
      text: "Entrada com e-mail e senha. A senha provisória pede troca no primeiro acesso.",
    },
    {
      title: "Permissão por cargo",
      text: "Cada usuário vê e altera só o que o cargo permite.",
    },
    {
      title: "Escritórios separados",
      text: "Os dados de um escritório não se misturam com os de outro.",
    },
    {
      title: "Termos e privacidade",
      text: "As regras de uso e de privacidade ficam nos documentos do rodapé.",
    },
  ],
} as const;

export const WAITLIST = {
  title: "Cadastre-se na lista de espera",
  lead: "Receba as promoções e dias grátis para usar o sistema.",
  items: [
    {
      title: "Promoções",
      text: "Condições especiais chegam no e-mail que você informar.",
    },
    {
      title: "Dias grátis",
      text: "Quando a vaga abrir, o convite traz dias para usar o sistema.",
    },
    {
      title: "Contato",
      text: "Nome, e-mail e Instagram servem para avisar você e para o contato desta lista.",
    },
  ],
  consentFallback:
    "Autorizo o uso do meu nome, e-mail e Instagram para avisar promoções, dias grátis e novidades da lista de espera do LegisPro.",
} as const;

export const FINAL_CTA = {
  title: "Sua advocacia merece menos trabalho manual e mais inteligência.",
  text: "Centralize seus processos, acompanhe movimentações e organize a gestão do seu escritório com o LegisPro.",
  primary: "Conhecer os planos",
  secondary: "Ver o sistema funcionando",
} as const;
