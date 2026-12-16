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
  eyebrow: "Gestão jurídica completa, com monitoramento de publicações",
  title: "Menos cadastros. Mais tempo para advogar.",
  lead: "Processos, prazos, clientes, documentos e financeiro em um só sistema. As publicações da sua OAB chegam para você conferir, sem começar cada cadastro do zero.",
  subtitle:
    "O monitoramento consulta as fontes oficiais disponíveis para a OAB e a UF informadas. Você confere o que chegou antes de seguir com o caso.",
  secondary: "Conhecer o sistema",
  proof: [
    "Cadastro sem cobrança",
    "Cancelamento na própria conta",
    "Atendimento humano",
  ],
} as const;

/** Selo do hero. Só existe com os dias que a oferta publicou. */
export function trialBadge(days: number | null | undefined): string | null {
  if (
    typeof days !== "number" ||
    !Number.isInteger(days) ||
    days < 1 ||
    days > 90
  ) {
    return null;
  }
  return days === 1
    ? "1 dia grátis para testar"
    : `${days} dias grátis para testar`;
}

/** E-mail institucional já usado pela agência. Não aparece como texto visível. */
export const CONTACT_EMAIL = "contato@leadforgedigital.com.br";

/** WhatsApp comercial da LeadForge Digital (`CONTATO_VENDAS` no repositório da agência). */
export const WHATSAPP = {
  number: "5554994480488",
  message: "Olá! Vim pela página do LegisPro e quero conhecer o sistema.",
  label: "Falar no WhatsApp",
} as const;

export function whatsappUrl(): string {
  return `https://wa.me/${WHATSAPP.number}?text=${encodeURIComponent(WHATSAPP.message)}`;
}

const TRIAL_BILLING =
  "O cadastro não pede cartão e não faz cobrança. A assinatura só é cobrada quando você contrata, e o valor é confirmado pelo servidor. Assinatura ativa pode ser cancelada na conta: o uso segue até o fim do período já pago.";

/** Antes da oferta responder. Não afirma dias nem que o teste está desligado. */
export const TRIAL_NOTE_PENDING = `Se houver período gratuito, a quantidade de dias é a que está ligada na oferta. ${TRIAL_BILLING}`;

/** A oferta respondeu com o teste desligado. */
export const TRIAL_NOTE_OFF = `Não há período gratuito nesta oferta. ${TRIAL_BILLING}`;

/**
 * Nota do teste. Número = dias que o cadastro novo recebe. `"off"` = política
 * desligada. `"unknown"` = a oferta ainda não respondeu.
 */
export function trialNote(
  state: number | "off" | "unknown" | null | undefined,
): string {
  if (state === "off") return TRIAL_NOTE_OFF;
  if (
    typeof state !== "number" ||
    !Number.isInteger(state) ||
    state < 1 ||
    state > 90
  ) {
    return TRIAL_NOTE_PENDING;
  }
  const period = state === 1 ? "1 dia grátis" : `${state} dias grátis`;
  return `O cadastro novo recebe ${period}, o número ligado agora na oferta. ${TRIAL_BILLING}`;
}

/** Resposta da pergunta sobre o teste, no mesmo critério da nota. */
export function trialFaqAnswer(
  state: number | "off" | "unknown" | null | undefined,
): string {
  if (state === "off") {
    return "O teste está desligado nesta oferta. A página não anuncia período gratuito e o cadastro não faz cobrança.";
  }
  if (
    typeof state !== "number" ||
    !Number.isInteger(state) ||
    state < 1 ||
    state > 90
  ) {
    return "Os dias são os que estão ligados na oferta no momento do cadastro. Se o teste estiver desligado, a página não anuncia período gratuito. O cadastro não faz cobrança.";
  }
  const period = state === 1 ? "1 dia grátis" : `${state} dias grátis`;
  return `O cadastro novo recebe ${period}. Esse número é o que está ligado agora na oferta. O cadastro não pede cartão e não faz cobrança.`;
}

/** Texto do teste só com os dias que a oferta publicou. Sem número, não afirma teste. */
export function trialCta(days: number | null | undefined): string | null {
  if (
    typeof days !== "number" ||
    !Number.isInteger(days) ||
    days < 1 ||
    days > 90
  ) {
    return null;
  }
  return days === 1
    ? "Testar grátis por 1 dia"
    : `Testar grátis por ${days} dias`;
}

export const HERO_DEMO = {
  title: "Monitoramento processual",
  sync: "Última sincronização concluída",
  status: "Ativo",
  stats: [
    { value: "84", label: "Processos localizados" },
    { value: "12", label: "Novas publicações" },
    { value: "76", label: "Dados importados" },
  ],
  rows: [
    { title: "Processo 000XXXX-01", detail: "Informações importadas" },
    { title: "Processo 000XXXX-02", detail: "Nova intimação" },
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
    "Com o monitoramento ativo, o LegisPro consulta as publicações disponíveis, sugere os campos que elas trazem e reúne publicações, intimações e comunicações judiciais para o escritório conferir.",
  fieldsTitle: "O que a publicação pode sugerir",
  fieldsNote:
    "O cliente continua sendo escolhido por você. Valor da causa, assunto, polos e comarca não entram prontos no cadastro.",
  notice:
    "A cobertura e a atualização dependem das fontes oficiais disponíveis e do plano contratado, e não substituem a conferência profissional. O advogado continua responsável por verificar as informações e os prazos processuais.",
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
  lead: "Processos, prazos, clientes, contratos, documentos, financeiro, publicações e a equipe do escritório no mesmo lugar.",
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
      title: "Crie a conta",
      text: "O cadastro não pede cartão e não faz cobrança.",
    },
    {
      title: "Inicie o período de teste",
      text: "Quando a oferta publicada inclui dias grátis, a conta nova recebe exatamente esses dias.",
    },
    {
      title: "Configure o escritório",
      text: "Dados do escritório, usuários e as áreas em que você atua.",
    },
    {
      title: "Ative o que o plano inclui",
      text: "O monitoramento pede OAB e UF quando o plano publicado traz o acompanhamento.",
    },
    {
      title: "Organize a rotina",
      text: "Prazos, documentos, tarefas e o financeiro no mesmo escritório.",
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
  title: "Sua rotina jurídica merece mais organização.",
  text: "Processos, prazos, publicações e financeiro no mesmo lugar. Escolha o plano e comece. Se preferir, tire as dúvidas com uma pessoa antes.",
  primary: "Ver planos",
  /** Feature-074: sem teste confirmado, o destaque é a demonstração. */
  example: "Ver exemplo de publicação",
} as const;

/** Para quem é. As faixas seguem os nomes dos planos da oferta, sem número inventado. */
export const AUDIENCE = {
  title: "Feito para a rotina de quem advoga",
  lead: "Do advogado que trabalha sozinho ao escritório que está montando equipe.",
  items: [
    {
      title: "Advogado autônomo",
      text: "Pare de juntar planilha, agenda e e-mail. Processos, prazos e honorários ficam em um painel só, e as publicações chegam para você conferir.",
      points: ["Prazos e agenda do dia", "Honorários e contas a receber"],
    },
    {
      title: "Pequeno escritório",
      text: "Cada pessoa vê o que o cargo permite. Tarefas com responsável e prazo, documentos ligados ao processo e o financeiro do escritório à vista.",
      points: ["Equipe com permissões", "Quadro de tarefas por etapa"],
    },
    {
      title: "Escritório em crescimento",
      text: "Mais usuários, mais processos e mais espaço quando precisar, contratados como extras da oferta, sem trocar de sistema.",
      points: ["Extras sob demanda", "Trilha de auditoria das ações"],
    },
  ],
} as const;

/** Serviços da oferta (implantação, treinamento, importação). Sem preço na landing. */
export const SERVICES = {
  title: "Ajuda para começar",
  text: "Você não começa sozinho: treinamento da equipe e importação dos seus processos para o escritório começar a usar o LegisPro com tudo no lugar.",
} as const;

/** Formas de pagamento aceitas na assinatura (política de cobrança). */
export const PAYMENT_NOTE =
  "Assinatura por cartão de crédito, débito ou Pix. O valor é confirmado pelo servidor na contratação.";

export const FAQ = [
  {
    q: "O que é o LegisPro?",
    a: CANONICAL_SENTENCE,
  },
  {
    q: "Como funciona o monitoramento?",
    a: "Você informa a OAB e a UF. O LegisPro consulta as publicações disponíveis para essa identificação, sugere os campos que elas trazem e reúne publicações, intimações e comunicações judiciais para o escritório conferir.",
  },
  {
    q: "Quais são as fontes e as limitações?",
    a: "A consulta usa as fontes oficiais de publicações disponíveis para a OAB e a UF informadas. A cobertura e a atualização dependem dessas fontes e do plano contratado: nem tudo o que acontece no processo chega por publicação. O advogado continua responsável por verificar as informações e os prazos processuais.",
  },
  {
    q: "Preciso cadastrar os processos manualmente?",
    a: "A publicação pode sugerir número, UF, órgão e classe. O cliente não entra sozinho. O que faltar continua no seu cadastro.",
  },
  {
    q: "Como funciona o teste gratuito?",
    a: trialFaqAnswer("unknown"),
  },
  {
    q: "Preciso informar cartão?",
    a: "Não. O cadastro não pede cartão. A cobrança só acontece quando você contrata a assinatura, e o valor é confirmado pelo servidor.",
  },
  {
    q: "Posso cancelar?",
    a: "Sim. Assinatura ativa pode ser cancelada na conta. O uso segue até o fim do período já pago. Cancelar não devolve o valor proporcional desse período. Nos 7 primeiros dias do primeiro pagamento, o reembolso integral é um direito da política de cobrança.",
  },
  {
    q: "Existe suporte humano?",
    a: "Sim. Use o botão Falar com o atendimento. A demonstração desta página é ilustrativa e usa dados fictícios.",
  },
  {
    q: "Como funciona a migração?",
    a: "Clientes podem ser importados por planilha. A mudança completa de outro sistema é combinada com o atendimento. Esta página não promete migração automática de todo o histórico.",
  },
  {
    q: "Posso adicionar usuários?",
    a: "A oferta publicada mostra quantos usuários entram em cada plano. Usuários adicionais, quando existem, aparecem como recurso extra da mesma oferta. Cada pessoa acessa o que o cargo permite.",
  },
  {
    q: "Como meus dados são protegidos?",
    a: "Cada escritório trabalha no próprio ambiente de dados. O acesso depende de login e do perfil. As ações ficam em trilha de auditoria. A política de privacidade e os termos de uso são os da LeadForge Digital. Esta página não declara certificação.",
  },
  {
    q: "O sistema atende advogados de todo o Brasil?",
    a: "O LegisPro é usado pelo navegador, em qualquer estado. A consulta de publicações depende das fontes disponíveis para a OAB e a UF informadas.",
  },
  {
    q: "Os preços desta página são fixos?",
    a: "Não. Nome, preço e limites vêm da oferta publicada na gestão de planos. Sem essa oferta, a página não mostra valor.",
  },
] as const;

export const OBJECTIONS = [
  {
    title: "Vou ter que cadastrar tudo de novo?",
    text: "A publicação pode sugerir número, UF, órgão e classe. O cliente não entra sozinho. O que faltar continua no seu cadastro.",
  },
  {
    title: "A cobertura é a mesma em todo lugar?",
    text: "A cobertura e a atualização dependem das fontes oficiais disponíveis e do plano contratado.",
  },
  {
    title: "E se eu não quiser o monitoramento?",
    text: "Os módulos de cada plano são os da oferta publicada. O comparativo mostra só o que essa oferta inclui.",
  },
] as const;

export const SUPPORT = {
  title: "Prefere ver com calma ou falar com alguém?",
  text: "A demonstração da página usa dados fictícios. O atendimento humano é o caminho ao lado.",
  demo: "Ver demonstração",
  human: "Falar com o atendimento",
} as const;

export const TRUST = {
  title: "Dados do escritório sob controle",
  items: [
    "Cada escritório trabalha no próprio ambiente de dados, sem mistura com outros.",
    "Cada pessoa vê e altera apenas o que o cargo permite, com trilha de auditoria das ações.",
    "Funciona direto no navegador, sem instalar nada: é só entrar e trabalhar, do escritório ou de casa.",
    "O advogado continua responsável por verificar as informações e os prazos processuais.",
  ],
} as const;

export const PLAN_MATRIX = {
  title: "Compare os planos",
  lead: "Limites e módulos de cada plano, como estão publicados na oferta.",
  swipe: "Deslize a tabela para ver todos os planos.",
  limitsGroup: "Limites",
  modulesGroup: "Módulos",
  resource: "Recurso",
  included: "Incluído",
  planned: "Em breve",
  absent: "Não incluído",
} as const;
