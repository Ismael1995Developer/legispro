import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const processClasses = [
  // ============================================
  // ÁREA PENAL
  // ============================================
  {
    code: 'ACAO_PENAL_SUMARISSIMO',
    name: 'AÇÃO PENAL - PROCEDIMENTO SUMARÍSSIMO',
    category: 'PENAL',
    description: 'Crimes de menor potencial ofensivo (pena máxima até 2 anos). Lei nº 9.099/95 (Juizados Especiais Criminais).'
  },
  {
    code: 'ACAO_PENAL_SUMARIO',
    name: 'AÇÃO PENAL - PROCEDIMENTO SUMÁRIO',
    category: 'PENAL',
    description: 'Crimes com pena máxima inferior a 4 anos. Art. 531 do Código de Processo Penal.'
  },
  {
    code: 'ACAO_PENAL_ORDINARIO',
    name: 'AÇÃO PENAL - PROCEDIMENTO ORDINÁRIO',
    category: 'PENAL',
    description: 'Crimes com pena máxima superior a 4 anos. Art. 394 do Código de Processo Penal.'
  },
  {
    code: 'TERMO_CIRCUNSTANCIADO',
    name: 'TERMO CIRCUNSTANCIADO',
    category: 'PENAL',
    description: 'Registro simplificado de infração penal de menor potencial ofensivo. Lei nº 9.099/95.'
  },
  {
    code: 'PRISAO_PREVENTIVA',
    name: 'PEDIDO DE PRISÃO PREVENTIVA',
    category: 'PENAL',
    description: 'Garantir ordem pública, ordem econômica, instrução criminal ou aplicação da lei penal. Arts. 311 a 316 do CPP.'
  },
  {
    code: 'CRIMES_CALUNIA_INJURIA_DIFAMACAO',
    name: 'CRIMES DE CALÚNIA, INJÚRIA E DIFAMAÇÃO DE COMPETÊNCIA DO JUIZ SINGULAR',
    category: 'PENAL',
    description: 'Crimes contra a honra. Arts. 138 a 140 do Código Penal.'
  },
  {
    code: 'MEDIDAS_PROTETIVAS_MARIA_PENHA',
    name: 'MEDIDAS PROTETIVAS DE URGÊNCIA (LEI MARIA DA PENHA) CRIMINAL',
    category: 'PENAL',
    description: 'Proteção de vítimas de violência doméstica. Lei nº 11.340/2006.'
  },
  {
    code: 'JUIZADO_ESPECIAL_CRIMINAL',
    name: 'PROCEDIMENTO DO JUIZADO ESPECIAL CRIMINAL',
    category: 'PENAL',
    description: 'Juizado Especial Criminal. Lei nº 9.099/95.'
  },
  {
    code: 'INQUERITO_POLICIAL',
    name: 'INQUÉRITO POLICIAL',
    category: 'PENAL',
    description: 'Investigação policial de crimes.'
  },
  {
    code: 'ACAO_PENAL_PRIVADA',
    name: 'AÇÃO PENAL PRIVADA',
    category: 'PENAL',
    description: 'Ação penal de iniciativa privada.'
  },
  {
    code: 'ACAO_PENAL_PUBLICA',
    name: 'AÇÃO PENAL PÚBLICA',
    category: 'PENAL',
    description: 'Ação penal de iniciativa pública.'
  },
  {
    code: 'HABEAS_CORPUS',
    name: 'HABEAS CORPUS',
    category: 'PENAL',
    description: 'Garantia constitucional de liberdade.'
  },
  {
    code: 'REVISAO_CRIMINAL',
    name: 'REVISÃO CRIMINAL',
    category: 'PENAL',
    description: 'Revisão de processo criminal.'
  },
  {
    code: 'EXECUCAO_PENAL',
    name: 'EXECUÇÃO PENAL',
    category: 'PENAL',
    description: 'Execução de pena criminal.'
  },
  {
    code: 'LIBERDADE_PROVISORIA',
    name: 'PEDIDO DE LIBERDADE PROVISÓRIA',
    category: 'PENAL',
    description: 'Solicitação de liberdade provisória.'
  },
  {
    code: 'RELAXAMENTO_PRISAO',
    name: 'PEDIDO DE RELAXAMENTO DE PRISÃO',
    category: 'PENAL',
    description: 'Solicitação de relaxamento de prisão.'
  },

  // ============================================
  // ÁREA CÍVEL
  // ============================================
  {
    code: 'PROCEDIMENTO_COMUM_CIVEL',
    name: 'PROCEDIMENTO COMUM CÍVEL',
    category: 'CIVIL',
    description: 'Procedimento padrão para causas cíveis. Código de Processo Civil (Lei 13.105/2015).'
  },
  {
    code: 'CUMPRIMENTO_SENTENCA',
    name: 'CUMPRIMENTO DE SENTENÇA',
    category: 'CIVIL',
    description: 'Execução de decisão judicial definitiva. Arts. 513 a 538 do CPC.'
  },
  {
    code: 'CUMPRIMENTO_PROVISORIO',
    name: 'CUMPRIMENTO PROVISÓRIO DE DECISÃO',
    category: 'CIVIL',
    description: 'Execução de decisão ainda sujeita a recurso. Art. 520 do CPC.'
  },
  {
    code: 'JUIZADO_ESPECIAL_CIVEL',
    name: 'PROCEDIMENTO DO JUIZADO ESPECIAL CÍVEL',
    category: 'CIVIL',
    description: 'Causas de até 40 salários mínimos. Lei nº 9.099/95.'
  },
  {
    code: 'ACAO_CIVIL_PUBLICA',
    name: 'AÇÃO CIVIL PÚBLICA',
    category: 'CIVIL',
    description: 'Ação para proteção de interesses difusos e coletivos.'
  },
  {
    code: 'ACAO_COBRANCA',
    name: 'AÇÃO DE COBRANÇA',
    category: 'CIVIL',
    description: 'Cobrança de dívidas e valores.'
  },
  {
    code: 'ACAO_INDENIZACAO',
    name: 'AÇÃO DE INDENIZAÇÃO',
    category: 'CIVIL',
    description: 'Reparação de danos materiais e morais.'
  },
  {
    code: 'ACAO_MONITORIA',
    name: 'AÇÃO MONITÓRIA',
    category: 'CIVIL',
    description: 'Cobrança de dívida líquida e certa.'
  },
  {
    code: 'ACAO_CONSIGNACAO_PAGAMENTO',
    name: 'AÇÃO DE CONSIGNAÇÃO EM PAGAMENTO',
    category: 'CIVIL',
    description: 'Depósito judicial de valores em pagamento.'
  },
  {
    code: 'ACAO_DECLARATORIA',
    name: 'AÇÃO DECLARATÓRIA',
    category: 'CIVIL',
    description: 'Declaração de existência ou inexistência de relação jurídica.'
  },
  {
    code: 'ACAO_ANULATORIA',
    name: 'AÇÃO ANULATÓRIA',
    category: 'CIVIL',
    description: 'Anulação de ato jurídico.'
  },
  {
    code: 'ACAO_REVISIONAL',
    name: 'AÇÃO REVISIONAL',
    category: 'CIVIL',
    description: 'Revisão de contrato.'
  },
  {
    code: 'ACAO_POSSESSORIA',
    name: 'AÇÃO POSSESSÓRIA',
    category: 'CIVIL',
    description: 'Proteção da posse.'
  },
  {
    code: 'REINTEGRACAO_POSSE',
    name: 'REINTEGRAÇÃO DE POSSE',
    category: 'CIVIL',
    description: 'Restituição da posse perdida.'
  },
  {
    code: 'MANUTENCAO_POSSE',
    name: 'MANUTENÇÃO DE POSSE',
    category: 'CIVIL',
    description: 'Manutenção da posse ameaçada.'
  },
  {
    code: 'INTERDITO_PROIBITORIO',
    name: 'INTERDITO PROIBITÓRIO',
    category: 'CIVIL',
    description: 'Impedimento de obra ou atividade.'
  },
  {
    code: 'ACAO_USUCAPIAO',
    name: 'AÇÃO DE USUCAPIÃO',
    category: 'CIVIL',
    description: 'Aquisição de propriedade por posse prolongada.'
  },
  {
    code: 'EMBARGOS_EXECUCAO',
    name: 'EMBARGOS À EXECUÇÃO',
    category: 'CIVIL',
    description: 'Oposição à execução.'
  },
  {
    code: 'EMBARGOS_TERCEIRO',
    name: 'EMBARGOS DE TERCEIRO',
    category: 'CIVIL',
    description: 'Oposição de terceiro à execução.'
  },
  {
    code: 'EXECUCAO_TITULO_EXTRAJUDICIAL',
    name: 'EXECUÇÃO DE TÍTULO EXTRAJUDICIAL',
    category: 'CIVIL',
    description: 'Execução de título extrajudicial.'
  },
  {
    code: 'EXECUCAO_FISCAL',
    name: 'EXECUÇÃO FISCAL',
    category: 'CIVIL',
    description: 'Execução de dívida ativa da Fazenda Pública.'
  },
  {
    code: 'EXECUCAO_ALIMENTOS',
    name: 'EXECUÇÃO DE ALIMENTOS',
    category: 'CIVIL',
    description: 'Execução de obrigação alimentar.'
  },
  {
    code: 'ACAO_DESPEJO',
    name: 'AÇÃO DE DESPEJO',
    category: 'CIVIL',
    description: 'Despejo por falta de pagamento ou término de contrato.'
  },
  {
    code: 'ACAO_RENOVATORIA_LOCACAO',
    name: 'AÇÃO RENOVATÓRIA DE LOCAÇÃO',
    category: 'CIVIL',
    description: 'Renovação de contrato de locação.'
  },
  {
    code: 'ACAO_PRESTACAO_CONTAS',
    name: 'AÇÃO DE PRESTAÇÃO DE CONTAS',
    category: 'CIVIL',
    description: 'Prestação de contas de administrador ou gestor.'
  },
  {
    code: 'JUIZADO_ESPECIAL_FEDERAL',
    name: 'PROCEDIMENTO DO JUIZADO ESPECIAL FEDERAL',
    category: 'CIVIL',
    description: 'Juizado Especial Federal.'
  },
  {
    code: 'JUIZADO_ESPECIAL_FAZENDA',
    name: 'PROCEDIMENTO DO JUIZADO ESPECIAL DA FAZENDA PÚBLICA',
    category: 'CIVIL',
    description: 'Juizado Especial da Fazenda Pública.'
  },
  {
    code: 'TUTELA_CAUTELAR',
    name: 'TUTELA CAUTELAR',
    category: 'CIVIL',
    description: 'Medida cautelar para garantir resultado útil do processo.'
  },
  {
    code: 'TUTELA_ANTECIPADA',
    name: 'TUTELA ANTECIPADA',
    category: 'CIVIL',
    description: 'Antecipação de tutela para evitar dano irreversível.'
  },
  {
    code: 'PRODUCAO_ANTECIPADA_PROVAS',
    name: 'PRODUÇÃO ANTECIPADA DE PROVAS',
    category: 'CIVIL',
    description: 'Produção antecipada de provas.'
  },

  // ============================================
  // DIREITO DE FAMÍLIA
  // ============================================
  {
    code: 'RECONHECIMENTO_EXTINCAO_UNIAO_ESTAVEL',
    name: 'Reconhecimento e Extinção de União Estável',
    category: 'FAMILIA',
    description: 'Declarar ou dissolver união estável. Código Civil (Art. 1.723).'
  },
  {
    code: 'GUARDA_FAMILIA',
    name: 'Guarda de Família',
    category: 'FAMILIA',
    description: 'Guarda de menores. Estatuto da Criança e do Adolescente + Código Civil.'
  },
  {
    code: 'DESTITUICAO_PODER_FAMILIAR',
    name: 'Destituição do Poder Familiar',
    category: 'FAMILIA',
    description: 'Destituição quando pais abandonam, maltratam ou colocam criança em risco. ECA.'
  },
  {
    code: 'ALIMENTOS_LEI_5478',
    name: 'ALIMENTOS - LEI ESPECIAL Nº 5.478/68',
    category: 'FAMILIA',
    description: 'Garantir sustento do alimentando. Lei de Alimentos.'
  },
  {
    code: 'ACAO_DIVORCIO',
    name: 'AÇÃO DE DIVÓRCIO',
    category: 'FAMILIA',
    description: 'Dissolução do casamento.'
  },
  {
    code: 'DIVORCIO_CONSENSUAL',
    name: 'DIVÓRCIO CONSENSUAL',
    category: 'FAMILIA',
    description: 'Divórcio por acordo entre as partes.'
  },
  {
    code: 'DIVORCIO_LITIGIOSO',
    name: 'DIVÓRCIO LITIGIOSO',
    category: 'FAMILIA',
    description: 'Divórcio contencioso.'
  },
  {
    code: 'SEPARACAO_JUDICIAL',
    name: 'SEPARAÇÃO JUDICIAL',
    category: 'FAMILIA',
    description: 'Separação judicial de corpos e bens.'
  },
  {
    code: 'REGULAMENTACAO_VISITAS',
    name: 'REGULAMENTAÇÃO DE VISITAS',
    category: 'FAMILIA',
    description: 'Regulamentação de visitas de pais a filhos.'
  },
  {
    code: 'REVISAO_ALIMENTOS',
    name: 'REVISÃO DE ALIMENTOS',
    category: 'FAMILIA',
    description: 'Revisão do valor de pensão alimentícia.'
  },
  {
    code: 'EXONERACAO_ALIMENTOS',
    name: 'EXONERAÇÃO DE ALIMENTOS',
    category: 'FAMILIA',
    description: 'Exoneração da obrigação alimentar.'
  },
  {
    code: 'INVESTIGACAO_PATERNIDADE',
    name: 'INVESTIGAÇÃO DE PATERNIDADE',
    category: 'FAMILIA',
    description: 'Investigação de paternidade biológica.'
  },
  {
    code: 'NEGATORIA_PATERNIDADE',
    name: 'NEGATÓRIA DE PATERNIDADE',
    category: 'FAMILIA',
    description: 'Negação de paternidade.'
  },
  {
    code: 'ADOCAO',
    name: 'ADOÇÃO',
    category: 'FAMILIA',
    description: 'Processo de adoção de menores.'
  },
  {
    code: 'TUTELA',
    name: 'TUTELA',
    category: 'FAMILIA',
    description: 'Tutela de menores ou incapazes.'
  },
  {
    code: 'CURATELA',
    name: 'CURATELA',
    category: 'FAMILIA',
    description: 'Curatela de incapazes.'
  },
  {
    code: 'INTERDICAO',
    name: 'INTERDIÇÃO',
    category: 'FAMILIA',
    description: 'Interdição de incapazes.'
  },

  // ============================================
  // MEDIDAS DE PROTEÇÃO
  // ============================================
  {
    code: 'PEDIDO_MEDIDA_PROTECAO',
    name: 'Pedido de Medida de Proteção',
    category: 'PROTECAO',
    description: 'Medidas de proteção para violência doméstica, risco a menores ou idosos.'
  },

  // ============================================
  // JURISDIÇÃO VOLUNTÁRIA
  // ============================================
  {
    code: 'OUTROS_PROCEDIMENTOS_JURISDICAO_VOLUNTARIA',
    name: 'OUTROS PROCEDIMENTOS DE JURISDIÇÃO VOLUNTÁRIA',
    category: 'JURISDICAO_VOLUNTARIA',
    description: 'Procedimentos sem conflito entre partes. Apenas intervenção judicial para validar ato.'
  },

  // ============================================
  // DIREITO EMPRESARIAL
  // ============================================
  {
    code: 'FALENCIA',
    name: 'FALÊNCIA',
    category: 'EMPRESARIAL',
    description: 'Processo de falência empresarial.'
  },
  {
    code: 'RECUPERACAO_JUDICIAL',
    name: 'RECUPERAÇÃO JUDICIAL',
    category: 'EMPRESARIAL',
    description: 'Recuperação judicial de empresa.'
  },
  {
    code: 'RECUPERACAO_EXTRAJUDICIAL',
    name: 'RECUPERAÇÃO EXTRAJUDICIAL',
    category: 'EMPRESARIAL',
    description: 'Recuperação extrajudicial de empresa.'
  },
  {
    code: 'DISSOLUCAO_SOCIEDADE',
    name: 'DISSOLUÇÃO DE SOCIEDADE',
    category: 'EMPRESARIAL',
    description: 'Dissolução de sociedade empresarial.'
  },

  // ============================================
  // DIREITO ADMINISTRATIVO / FAZENDA PÚBLICA
  // ============================================
  {
    code: 'MANDADO_SEGURANCA',
    name: 'MANDADO DE SEGURANÇA',
    category: 'ADMINISTRATIVO',
    description: 'Proteção de direito líquido e certo contra ato de autoridade.'
  },
  {
    code: 'MANDADO_SEGURANCA_COLETIVO',
    name: 'MANDADO DE SEGURANÇA COLETIVO',
    category: 'ADMINISTRATIVO',
    description: 'Mandado de segurança coletivo.'
  },
  {
    code: 'ACAO_POPULAR',
    name: 'AÇÃO POPULAR',
    category: 'ADMINISTRATIVO',
    description: 'Ação para anular ato lesivo ao patrimônio público.'
  },
  {
    code: 'ACAO_IMPROBIDADE_ADMINISTRATIVA',
    name: 'AÇÃO DE IMPROBIDADE ADMINISTRATIVA',
    category: 'ADMINISTRATIVO',
    description: 'Ação por ato de improbidade administrativa. Lei 8.429/92.'
  },

  // ============================================
  // RECURSOS
  // ============================================
  {
    code: 'APELACAO',
    name: 'APELAÇÃO',
    category: 'RECURSO',
    description: 'Recurso de apelação contra sentença.'
  },
  {
    code: 'AGRAVO_INSTRUMENTO',
    name: 'AGRAVO DE INSTRUMENTO',
    category: 'RECURSO',
    description: 'Agravo de instrumento contra decisão interlocutória.'
  },
  {
    code: 'AGRAVO_INTERNO',
    name: 'AGRAVO INTERNO',
    category: 'RECURSO',
    description: 'Agravo interno.'
  },
  {
    code: 'EMBARGOS_DECLARACAO',
    name: 'EMBARGOS DE DECLARAÇÃO',
    category: 'RECURSO',
    description: 'Embargos de declaração para esclarecimento ou correção.'
  },
  {
    code: 'RECURSO_ESPECIAL',
    name: 'RECURSO ESPECIAL',
    category: 'RECURSO',
    description: 'Recurso especial ao STJ.'
  },
  {
    code: 'RECURSO_EXTRAORDINARIO',
    name: 'RECURSO EXTRAORDINÁRIO',
    category: 'RECURSO',
    description: 'Recurso extraordinário ao STF.'
  }
];

export async function seedProcessClasses() {
  console.log('🌱 Iniciando seed de classes processuais...');

  for (const processClass of processClasses) {
    await prisma.processClass.upsert({
      where: { code: processClass.code },
      update: processClass,
      create: processClass
    });
  }

  console.log(`✅ ${processClasses.length} classes processuais criadas/atualizadas!`);
}

if (require.main === module) {
  seedProcessClasses()
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
