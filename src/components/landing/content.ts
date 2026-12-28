/**
 * Textos da landing do Legispro. Só afirma o que o produto faz hoje:
 * nada de "tempo real", "todos os tribunais" ou contagem automática de prazo.
 * Preço e limites NÃO ficam aqui: vêm da oferta (`lib/landing/offer`).
 */

import type { PublicPage } from "@/lib/landing/public-pages";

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
  demoMessage:
    "Olá! Vim pela página do LegisPro e quero agendar uma demonstração rápida de 15 minutos.",
  label: "Falar no WhatsApp",
  demoLabel: "Agendar demonstração rápida (15 min) no WhatsApp",
  demoShort: "Agendar demonstração",
} as const;

export function whatsappUrl(message: string = WHATSAPP.message): string {
  return `https://wa.me/${WHATSAPP.number}?text=${encodeURIComponent(message)}`;
}

/** WhatsApp comercial com o pedido de demonstração já escrito. */
export function whatsappDemoUrl(): string {
  return whatsappUrl(WHATSAPP.demoMessage);
}

const TRIAL_BILLING =
  "O cadastro não pede cartão e não gera cobrança. Você só paga se decidir assinar e pode cancelar quando quiser, na própria conta.";

/** Antes da oferta responder. Não afirma dias nem que o teste está desligado. */
export const TRIAL_NOTE_PENDING = TRIAL_BILLING;

/** A oferta respondeu com o teste desligado. */
export const TRIAL_NOTE_OFF = `Não há período gratuito no momento. ${TRIAL_BILLING}`;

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
  return `Sua conta nova começa com ${period}. ${TRIAL_BILLING}`;
}

/** Resposta da pergunta sobre o teste, no mesmo critério da nota. */
export function trialFaqAnswer(
  state: number | "off" | "unknown" | null | undefined,
): string {
  if (state === "off") {
    return "No momento não há período gratuito. Você pode agendar uma demonstração pelo WhatsApp e conhecer o sistema antes de assinar.";
  }
  if (
    typeof state !== "number" ||
    !Number.isInteger(state) ||
    state < 1 ||
    state > 90
  ) {
    return "Quando o período gratuito está disponível, os dias aparecem no topo desta página. Você cria a conta, configura o escritório e usa o sistema nesse período. O cadastro não pede cartão e não gera cobrança.";
  }
  const period = state === 1 ? "1 dia grátis" : `${state} dias grátis`;
  return `Você cria a conta e recebe ${period} para usar o sistema com a rotina do seu escritório. O cadastro não pede cartão e não gera cobrança. No fim do período, você decide se quer assinar.`;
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
  return "Testar grátis sem cartão";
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
  mockLabel: "Tela ilustrativa",
  repeat: "Ver passo a passo",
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
      text: "O cadastro não pede cartão e não gera cobrança.",
    },
    {
      title: "Conheça o sistema por dentro",
      text: "Explore os módulos com calma ou peça uma demonstração rápida pelo WhatsApp.",
    },
    {
      title: "Configure o escritório",
      text: "Dados do escritório, usuários e as áreas em que você atua.",
    },
    {
      title: "Ative as publicações da sua OAB",
      text: "A consulta ao DJEN já vem no plano: basta informar a OAB e a UF.",
    },
    {
      title: "Organize a rotina",
      text: "Prazos, documentos, tarefas e o financeiro no mesmo escritório.",
    },
  ],
} as const;

/**
 * Os dois níveis de acompanhamento pela OAB. O DJEN é a fonte oficial e
 * gratuita, em todo plano; o avançado é o módulo pago, sem citar fornecedor.
 */
export const OAB_FEATURES = {
  djen: "Publicações e intimações pela OAB (DJEN)",
  advanced:
    "Monitoramento jurídico avançado: processos sigilosos e cobertura ampliada",
} as const;

export const PLANS = {
  title: "Escolha o plano do seu escritório",
  subtitle:
    "Compare equipe, limites e acompanhamento de publicações pela OAB, e escolha o que cabe no seu escritório hoje.",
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
  text: "Processos, prazos, publicações e financeiro no mesmo lugar. Comece agora ou tire as dúvidas com uma pessoa antes.",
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
      text: "Pare de juntar planilha, agenda e e-mail. Processos, prazos e honorários ficam em um painel só, e as publicações da sua OAB no DJEN já vêm incluídas.",
      points: ["Prazos e agenda do dia", "Honorários e contas a receber"],
      href: "/para-advogados-autonomos",
      link: "LegisPro para advogados autônomos",
    },
    {
      title: "Pequeno escritório",
      text: "Cada pessoa vê o que o cargo permite. Tarefas com responsável e prazo, documentos ligados ao processo e o financeiro do escritório à vista.",
      points: ["Equipe com permissões", "Quadro de tarefas por etapa"],
    },
    {
      title: "Escritório em crescimento",
      text: "Mais usuários, mais processos e mais espaço quando precisar, contratados à parte, sem trocar de sistema.",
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
  "Pague com cartão de crédito, débito ou Pix. Sem fidelidade e sem multa para cancelar.";

export const FAQ = [
  {
    q: "O que é o LegisPro?",
    a: CANONICAL_SENTENCE,
  },
  {
    q: "Como funciona o monitoramento?",
    a: "Você informa a OAB e a UF. O LegisPro consulta as publicações disponíveis para essa identificação, sugere os campos que elas trazem e reúne publicações, intimações e comunicações judiciais para o escritório conferir. Todos os planos já incluem a consulta ao DJEN, o diário oficial do CNJ. Os planos com monitoramento jurídico avançado acrescentam o recebimento automático e os avisos de processos sigilosos, para acompanhamentos mais complexos. O conteúdo sob sigilo continua restrito à consulta no tribunal, com o seu acesso.",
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
    a: "Não. O cadastro não pede cartão. A cobrança só acontece se você decidir assinar um plano.",
  },
  {
    q: "Posso cancelar?",
    a: "Sim, quando quiser, na própria conta e sem multa. O uso segue até o fim do período já pago, sem devolução proporcional. Nos 7 primeiros dias do primeiro pagamento, você tem direito ao reembolso integral.",
  },
  {
    q: "Existe suporte humano?",
    a: "Sim. Você fala com uma pessoa pelo WhatsApp, antes e depois de assinar. Também dá para agendar uma demonstração rápida, de 15 minutos.",
  },
  {
    q: "Como funciona a migração?",
    a: "Você importa seus clientes por planilha. Se está saindo de outro sistema, fale com o atendimento: avaliamos com você o que dá para trazer e por onde começar.",
  },
  {
    q: "Posso adicionar usuários?",
    a: "Sim. Cada plano já inclui uma quantidade de usuários, e você pode contratar usuários adicionais quando a equipe crescer. Cada pessoa acessa só o que o cargo permite.",
  },
  {
    q: "Como meus dados são protegidos?",
    a: "Os dados de cada escritório ficam isolados dos demais. O acesso exige login, cada pessoa vê só o que o cargo permite e as ações ficam registradas em trilha de auditoria. O tratamento dos dados segue a política de privacidade da LeadForge Digital e a LGPD.",
  },
  {
    q: "O sistema atende advogados de todo o Brasil?",
    a: "O LegisPro é usado pelo navegador, em qualquer estado. A consulta de publicações depende das fontes disponíveis para a OAB e a UF informadas.",
  },
  {
    q: "Como funciona a cobrança mensal e anual?",
    a: "Você escolhe pagar por mês ou por ano. O valor de cada ciclo aparece na tabela de planos, com a economia do anual quando houver. Não há fidelidade: você cancela na própria conta e usa até o fim do período já pago.",
  },
] as const;

/** Páginas de entrada da busca, ligadas no rodapé. */
export const FEATURE_LINKS: readonly { href: PublicPage; label: string }[] = [
  {
    href: "/funcionalidades/monitoramento-publicacoes-oab",
    label: "Publicações pela OAB",
  },
  {
    href: "/funcionalidades/controle-de-prazos-juridicos",
    label: "Controle de prazos",
  },
  { href: "/para-advogados-autonomos", label: "Para advogados autônomos" },
];

/** Objeções reais de quem está decidindo. Só o que o produto faz hoje. */
export const OBJECTIONS = {
  title: "O que costuma travar a decisão",
  items: [
    {
      title: "“Minha vida está em planilhas.”",
      text: "Comece importando seus clientes por planilha. Os processos entram aos poucos, e uma publicação já pode sugerir número, UF, órgão e classe do cadastro.",
    },
    {
      title: "“E se eu não me adaptar?”",
      text: "Você cancela na própria conta, sem fidelidade e sem multa, e usa até o fim do período já pago. Clientes, processos e acordos podem ser exportados em planilha.",
    },
    {
      title: "“Meus clientes confiam dados sigilosos a mim.”",
      text: "Os dados do seu escritório ficam isolados dos demais. Cada pessoa da equipe vê só o que o cargo permite, e as ações ficam registradas.",
    },
    {
      title: "“Vou ficar sozinho depois de assinar?”",
      text: "Não. O suporte é feito por pessoas, pelo WhatsApp. Se quiser ver antes, agende uma demonstração de 15 minutos.",
    },
  ],
} as const;

/**
 * Empresa responsável. O CNPJ só aparece na página depois de preenchido aqui
 * com o número oficial: enquanto for `null`, nada é exibido.
 */
export const COMPANY: { name: string; cnpj: string | null } = {
  name: "LeadForge Digital",
  cnpj: null,
};

export const TRUST = {
  title: "Quem cuida do LegisPro com você",
  lead: "O LegisPro é desenvolvido e mantido pela LeadForge Digital, empresa brasileira de software. Quando precisar, você fala com uma pessoa da equipe.",
  items: [
    {
      title: "Suporte humano",
      text: "Atendimento pelo WhatsApp, em português, antes e depois da assinatura.",
    },
    {
      title: "Dados isolados por escritório",
      text: "Cada escritório trabalha no próprio ambiente, com permissões por cargo e trilha de auditoria.",
    },
    {
      title: "Privacidade e LGPD",
      text: "Política de privacidade e termos de uso públicos. Os cookies de medição só entram com o seu aceite.",
    },
    {
      title: "Cancelamento sem multa",
      text: "Sem fidelidade. Você cancela na própria conta e usa até o fim do período já pago.",
    },
  ],
} as const;

export interface Testimonial {
  name: string;
  /** Ex.: "Advogada trabalhista, Porto Alegre/RS". */
  role: string;
  quote: string;
}

/**
 * Depoimentos reais, com autorização escrita da pessoa. Vazio = a seção não
 * aparece. Nunca preencher com texto de exemplo.
 */
export const TESTIMONIALS: readonly Testimonial[] = [];

export const PLAN_MATRIX = {
  title: "Compare os planos",
  lead: "Veja lado a lado os limites e os módulos de cada plano.",
  swipe: "Deslize a tabela para ver todos os planos.",
  limitsGroup: "Limites",
  modulesGroup: "Módulos",
  resource: "Recurso",
  included: "Incluído",
  planned: "Em breve",
  absent: "Não incluído",
} as const;
