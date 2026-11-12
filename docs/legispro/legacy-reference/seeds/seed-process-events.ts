import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const processEvents = [
  // ============================================
  // COMUNICAÇÕES E PUBLICAÇÕES
  // ============================================
  {
    code: 'PUBLICADO_DJE',
    name: 'Publicado no DJE',
    category: 'COMUNICACAO',
    description: 'Publicação no Diário da Justiça Eletrônico'
  },
  {
    code: 'PUBLICADO_DJEN',
    name: 'Publicado no DJEN',
    category: 'COMUNICACAO',
    description: 'Publicação no Diário da Justiça Eletrônico Nacional'
  },
  {
    code: 'PUBLICADO_DIARIO_JUSTICA',
    name: 'Publicado no Diário da Justiça',
    category: 'COMUNICACAO',
    description: 'Publicação no Diário da Justiça'
  },
  {
    code: 'PUBLICADO_PAUTA',
    name: 'Publicado em pauta',
    category: 'COMUNICACAO',
    description: 'Publicação em pauta de julgamento'
  },
  {
    code: 'PUBLICADO_EDITAL',
    name: 'Publicado edital',
    category: 'COMUNICACAO',
    description: 'Publicação de edital'
  },
  {
    code: 'DISPONIBILIZADO_DJE',
    name: 'Disponibilizado no DJE',
    category: 'COMUNICACAO',
    description: 'Disponibilizado no Diário da Justiça Eletrônico'
  },
  {
    code: 'DISPONIBILIZADO_DJEN',
    name: 'Disponibilizado no DJEN',
    category: 'COMUNICACAO',
    description: 'Disponibilizado no Diário da Justiça Eletrônico Nacional'
  },
  {
    code: 'CERTIDAO_PUBLICACAO',
    name: 'Certidão de publicação',
    category: 'COMUNICACAO',
    description: 'Certidão de publicação expedida'
  },
  {
    code: 'PUBLICACAO_DESPACHO',
    name: 'Publicação de despacho',
    category: 'COMUNICACAO',
    description: 'Publicação de despacho'
  },
  {
    code: 'PUBLICACAO_DECISAO',
    name: 'Publicação de decisão',
    category: 'COMUNICACAO',
    description: 'Publicação de decisão'
  },
  {
    code: 'PUBLICACAO_SENTENCA',
    name: 'Publicação de sentença',
    category: 'COMUNICACAO',
    description: 'Publicação de sentença'
  },

  // ============================================
  // INTIMAÇÕES
  // ============================================
  {
    code: 'INTIMADO_SECRETARIA',
    name: 'Intimado em Secretaria',
    category: 'COMUNICACAO',
    description: 'Intimação realizada em secretaria'
  },
  {
    code: 'INTIMACAO_ELETRONICA_EXPEDIDA',
    name: 'Intimação eletrônica expedida',
    category: 'COMUNICACAO',
    description: 'Intimação eletrônica expedida'
  },
  {
    code: 'INTIMACAO_ELETRONICA_RECEBIDA',
    name: 'Intimação eletrônica recebida',
    category: 'COMUNICACAO',
    description: 'Intimação eletrônica recebida pela parte'
  },
  {
    code: 'INTIMACAO_ELETRONICA_CONFIRMADA',
    name: 'Intimação eletrônica confirmada',
    category: 'COMUNICACAO',
    description: 'Intimação eletrônica confirmada'
  },
  {
    code: 'INTIMACAO_ENVIADA',
    name: 'Intimação enviada',
    category: 'COMUNICACAO',
    description: 'Intimação enviada'
  },
  {
    code: 'INTIMACAO_LIDA',
    name: 'Intimação lida',
    category: 'COMUNICACAO',
    description: 'Intimação lida pela parte'
  },
  {
    code: 'INTIMACAO_PORTAL',
    name: 'Intimação via portal',
    category: 'COMUNICACAO',
    description: 'Intimação realizada via portal'
  },
  {
    code: 'INTIMACAO_OFICIAL_JUSTICA',
    name: 'Intimação por oficial de justiça',
    category: 'COMUNICACAO',
    description: 'Intimação realizada por oficial de justiça'
  },
  {
    code: 'INTIMACAO_CORREIOS',
    name: 'Intimação via correios',
    category: 'COMUNICACAO',
    description: 'Intimação enviada via correios'
  },
  {
    code: 'INTIMACAO_PARTE_AUTORA',
    name: 'Intimação da parte autora',
    category: 'COMUNICACAO',
    description: 'Intimação da parte autora'
  },
  {
    code: 'INTIMACAO_PARTE_RE',
    name: 'Intimação da parte ré',
    category: 'COMUNICACAO',
    description: 'Intimação da parte ré'
  },
  {
    code: 'INTIMACAO_ADVOGADO',
    name: 'Intimação do advogado',
    category: 'COMUNICACAO',
    description: 'Intimação do advogado'
  },
  {
    code: 'CONFIRMADA_INTIMACAO_ELETRONICA',
    name: 'Confirmada a intimação eletrônica',
    category: 'COMUNICACAO',
    description: 'Intimação eletrônica confirmada'
  },
  {
    code: 'EXPEDIDA_CERTIFICADA_INTIMACAO_ELETRONICA',
    name: 'Expedida/certificada a intimação eletrônica - Despacho/Decisão',
    category: 'COMUNICACAO',
    description: 'Intimação eletrônica expedida/certificada para despacho ou decisão'
  },

  // ============================================
  // PRAZOS
  // ============================================
  {
    code: 'PRAZO_INICIADO',
    name: 'Prazo iniciado',
    category: 'PRAZO',
    description: 'Prazo processual iniciado'
  },
  {
    code: 'PRAZO_ABERTO',
    name: 'Prazo aberto',
    category: 'PRAZO',
    description: 'Prazo processual aberto'
  },
  {
    code: 'PRAZO_EM_CURSO',
    name: 'Prazo em curso',
    category: 'PRAZO',
    description: 'Prazo processual em curso'
  },
  {
    code: 'DECORRIDO_PRAZO',
    name: 'Decorrido prazo',
    category: 'PRAZO',
    description: 'Prazo processual decorrido'
  },
  {
    code: 'PRAZO_ENCERRADO',
    name: 'Prazo encerrado',
    category: 'PRAZO',
    description: 'Prazo processual encerrado'
  },
  {
    code: 'PRAZO_PRORROGADO',
    name: 'Prazo prorrogado',
    category: 'PRAZO',
    description: 'Prazo processual prorrogado'
  },
  {
    code: 'PRAZO_SUSPENSO',
    name: 'Prazo suspenso',
    category: 'PRAZO',
    description: 'Prazo processual suspenso'
  },

  // ============================================
  // AUDIÊNCIAS
  // ============================================
  {
    code: 'AUDIENCIA_DESIGNADA',
    name: 'Audiência designada',
    category: 'AUDIENCIA',
    description: 'Audiência designada pelo juiz'
  },
  {
    code: 'AUDIENCIA_REDESIGNADA',
    name: 'Audiência redesignada',
    category: 'AUDIENCIA',
    description: 'Audiência redesignada para nova data'
  },
  {
    code: 'AUDIENCIA_CANCELADA',
    name: 'Audiência cancelada',
    category: 'AUDIENCIA',
    description: 'Audiência cancelada'
  },
  {
    code: 'AUDIENCIA_REALIZADA',
    name: 'Audiência realizada',
    category: 'AUDIENCIA',
    description: 'Audiência realizada'
  },
  {
    code: 'AUDIENCIA_CONCILIACAO_DESIGNADA',
    name: 'Audiência de conciliação designada',
    category: 'AUDIENCIA',
    description: 'Audiência de conciliação designada'
  },
  {
    code: 'AUDIENCIA_CONCILIACAO_REALIZADA',
    name: 'Audiência de conciliação realizada',
    category: 'AUDIENCIA',
    description: 'Audiência de conciliação realizada'
  },
  {
    code: 'AUDIENCIA_INSTRUCAO_DESIGNADA',
    name: 'Audiência de instrução designada',
    category: 'AUDIENCIA',
    description: 'Audiência de instrução designada'
  },
  {
    code: 'AUDIENCIA_INSTRUCAO_REALIZADA',
    name: 'Audiência de instrução realizada',
    category: 'AUDIENCIA',
    description: 'Audiência de instrução realizada'
  },
  {
    code: 'AUDIENCIA_MEDIACAO_DESIGNADA',
    name: 'Audiência de mediação designada',
    category: 'AUDIENCIA',
    description: 'Audiência de mediação designada'
  },
  {
    code: 'AUDIENCIA_MEDIACAO_REALIZADA',
    name: 'Audiência de mediação realizada',
    category: 'AUDIENCIA',
    description: 'Audiência de mediação realizada'
  },
  {
    code: 'COMUNICACAO_ELETRONICA_RECEBIDA_AUDIENCIA',
    name: 'Comunicação eletrônica recebida - Audiência (re)designada',
    category: 'AUDIENCIA',
    description: 'Comunicação eletrônica recebida sobre audiência designada ou redesignada'
  },

  // ============================================
  // MOVIMENTAÇÕES DO PROCESSO
  // ============================================
  {
    code: 'PROCESSO_DISTRIBUIDO',
    name: 'Processo distribuído',
    category: 'OUTROS',
    description: 'Processo distribuído para juiz ou vara'
  },
  {
    code: 'PROCESSO_REDISTRIBUIDO',
    name: 'Processo redistribuído',
    category: 'OUTROS',
    description: 'Processo redistribuído para outro juiz ou vara'
  },
  {
    code: 'PROCESSO_AUTUADO',
    name: 'Processo autuado',
    category: 'OUTROS',
    description: 'Processo autuado'
  },
  {
    code: 'PROCESSO_CONCLUSO_JUIZ',
    name: 'Processo concluso ao juiz',
    category: 'OUTROS',
    description: 'Processo concluso ao juiz para decisão'
  },
  {
    code: 'PROCESSO_REMETIDO_JUIZ',
    name: 'Processo remetido ao juiz',
    category: 'OUTROS',
    description: 'Processo remetido ao juiz'
  },
  {
    code: 'PROCESSO_REMETIDO_MP',
    name: 'Processo remetido ao Ministério Público',
    category: 'OUTROS',
    description: 'Processo remetido ao Ministério Público'
  },
  {
    code: 'PROCESSO_REMETIDO_CONTADORIA',
    name: 'Processo remetido à contadoria',
    category: 'OUTROS',
    description: 'Processo remetido à contadoria'
  },
  {
    code: 'PROCESSO_REMETIDO_SECRETARIA',
    name: 'Processo remetido à secretaria',
    category: 'OUTROS',
    description: 'Processo remetido à secretaria'
  },
  {
    code: 'PROCESSO_ARQUIVADO',
    name: 'Processo arquivado',
    category: 'OUTROS',
    description: 'Processo arquivado'
  },
  {
    code: 'PROCESSO_DESARQUIVADO',
    name: 'Processo desarquivado',
    category: 'OUTROS',
    description: 'Processo desarquivado'
  },
  {
    code: 'REMETIDOS_AUTOS',
    name: 'Remetidos os Autos',
    category: 'OUTROS',
    description: 'Autos remetidos'
  },
  {
    code: 'REMETIDOS_AUTOS_REMESSA_EXTERNA',
    name: 'Remetidos os Autos - Remessa Externa',
    category: 'OUTROS',
    description: 'Autos remetidos externamente'
  },

  // ============================================
  // DECISÕES JUDICIAIS
  // ============================================
  {
    code: 'DESPACHO_PROFERIDO',
    name: 'Despacho proferido',
    category: 'DECISAO',
    description: 'Despacho judicial proferido'
  },
  {
    code: 'DECISAO_PROFERIDA',
    name: 'Decisão proferida',
    category: 'DECISAO',
    description: 'Decisão judicial proferida'
  },
  {
    code: 'SENTENCA_PROFERIDA',
    name: 'Sentença proferida',
    category: 'DECISAO',
    description: 'Sentença judicial proferida'
  },
  {
    code: 'SENTENCA_PUBLICADA',
    name: 'Sentença publicada',
    category: 'DECISAO',
    description: 'Sentença publicada'
  },
  {
    code: 'ACORDAO_PUBLICADO',
    name: 'Acórdão publicado',
    category: 'DECISAO',
    description: 'Acórdão publicado'
  },
  {
    code: 'DECISAO_INTERLOCUTORIA',
    name: 'Decisão interlocutória',
    category: 'DECISAO',
    description: 'Decisão interlocutória proferida'
  },

  // ============================================
  // RECURSOS
  // ============================================
  {
    code: 'RECURSO_INTERPOSTO',
    name: 'Recurso interposto',
    category: 'RECURSO',
    description: 'Recurso interposto'
  },
  {
    code: 'RECURSO_RECEBIDO',
    name: 'Recurso recebido',
    category: 'RECURSO',
    description: 'Recurso recebido pelo tribunal'
  },
  {
    code: 'RECURSO_NAO_ADMITIDO',
    name: 'Recurso não admitido',
    category: 'RECURSO',
    description: 'Recurso não admitido'
  },
  {
    code: 'RECURSO_REMETIDO_TRIBUNAL',
    name: 'Recurso remetido ao tribunal',
    category: 'RECURSO',
    description: 'Recurso remetido ao tribunal'
  },
  {
    code: 'RECURSO_DISTRIBUIDO',
    name: 'Recurso distribuído',
    category: 'RECURSO',
    description: 'Recurso distribuído para relator'
  },

  // ============================================
  // EXECUÇÃO / CUMPRIMENTO
  // ============================================
  {
    code: 'CUMPRIMENTO_SENTENCA_INICIADO',
    name: 'Cumprimento de sentença iniciado',
    category: 'EXECUCAO',
    description: 'Cumprimento de sentença iniciado'
  },
  {
    code: 'CUMPRIMENTO_SENTENCA_REQUERIDO',
    name: 'Cumprimento de sentença requerido',
    category: 'EXECUCAO',
    description: 'Cumprimento de sentença requerido'
  },
  {
    code: 'PENHORA_REALIZADA',
    name: 'Penhora realizada',
    category: 'EXECUCAO',
    description: 'Penhora de bens realizada'
  },
  {
    code: 'PENHORA_REGISTRADA',
    name: 'Penhora registrada',
    category: 'EXECUCAO',
    description: 'Penhora registrada em cartório'
  },
  {
    code: 'BLOQUEIO_SISBAJUD',
    name: 'Bloqueio via SISBAJUD',
    category: 'EXECUCAO',
    description: 'Bloqueio de valores via SISBAJUD'
  },
  {
    code: 'BLOQUEIO_RENAJUD',
    name: 'Bloqueio via RENAJUD',
    category: 'EXECUCAO',
    description: 'Bloqueio de valores via RENAJUD'
  },
  {
    code: 'LEILAO_DESIGNADO',
    name: 'Leilão designado',
    category: 'EXECUCAO',
    description: 'Leilão de bens penhorados designado'
  },

  // ============================================
  // DOCUMENTOS
  // ============================================
  {
    code: 'PETICAO_JUNTADA',
    name: 'Petição juntada',
    category: 'DOCUMENTO',
    description: 'Petição juntada aos autos'
  },
  {
    code: 'PETICAO_PROTOCOLADA_JUNTADA',
    name: 'PETIÇÃO PROTOCOLADA JUNTADA',
    category: 'DOCUMENTO',
    description: 'Petição protocolada e juntada aos autos'
  },
  {
    code: 'DOCUMENTO_JUNTADO',
    name: 'Documento juntado',
    category: 'DOCUMENTO',
    description: 'Documento juntado aos autos'
  },
  {
    code: 'JUNTADA_PECAS_DIGITALIZADAS',
    name: 'Juntada de peças digitalizadas',
    category: 'DOCUMENTO',
    description: 'Juntada de peças digitalizadas'
  },
  {
    code: 'CERTIDAO_JUNTADA',
    name: 'Certidão juntada',
    category: 'DOCUMENTO',
    description: 'Certidão juntada aos autos'
  },
  {
    code: 'JUNTADA_CERTIDAO_EXCLUSAO_ADVOGADO',
    name: 'Juntada de Certidão - Exclusão de advogado/procurador',
    category: 'DOCUMENTO',
    description: 'Juntada de certidão de exclusão de advogado ou procurador'
  },
  {
    code: 'MANDADO_EXPEDIDO',
    name: 'Mandado expedido',
    category: 'DOCUMENTO',
    description: 'Mandado expedido'
  },
  {
    code: 'MANDADO_CUMPRIDO',
    name: 'Mandado cumprido',
    category: 'DOCUMENTO',
    description: 'Mandado cumprido'
  },
  {
    code: 'OFICIO_EXPEDIDO',
    name: 'Ofício expedido',
    category: 'DOCUMENTO',
    description: 'Ofício expedido'
  },
  {
    code: 'OFICIO_RECEBIDO',
    name: 'Ofício recebido',
    category: 'DOCUMENTO',
    description: 'Ofício recebido'
  },
  {
    code: 'EXPEDICAO_CARTA_CORREIO',
    name: 'Expedição de Carta pelo Correio',
    category: 'DOCUMENTO',
    description: 'Expedição de carta pelo correio'
  },

  // ============================================
  // OUTRAS MOVIMENTAÇÕES
  // ============================================
  {
    code: 'CARGA_ADVOGADO',
    name: 'Carga para advogado',
    category: 'OUTROS',
    description: 'Processo carregado para advogado'
  },
  {
    code: 'CARGA_DEVOLVIDA',
    name: 'Carga devolvida',
    category: 'OUTROS',
    description: 'Carga devolvida'
  },
  {
    code: 'VISTA_MP',
    name: 'Vista ao Ministério Público',
    category: 'OUTROS',
    description: 'Vista concedida ao Ministério Público'
  },
  {
    code: 'VISTA_DEFENSORIA',
    name: 'Vista à Defensoria Pública',
    category: 'OUTROS',
    description: 'Vista concedida à Defensoria Pública'
  },
  {
    code: 'CONCLUSO_DECISAO',
    name: 'Concluso para decisão',
    category: 'OUTROS',
    description: 'Processo concluso para decisão'
  },
  {
    code: 'CONCLUSO_DESPACHO',
    name: 'Concluso para despacho',
    category: 'OUTROS',
    description: 'Processo concluso para despacho'
  },
  {
    code: 'CONCLUSO_SENTENCA',
    name: 'Concluso para sentença',
    category: 'OUTROS',
    description: 'Processo concluso para sentença'
  },
  {
    code: 'CONCLUSOS_JULGAMENTO',
    name: 'Conclusos para julgamento',
    category: 'OUTROS',
    description: 'Processos conclusos para julgamento'
  },
  {
    code: 'COMUNICACAO_ELETRONICA_RECEBIDA_BAIXADO',
    name: 'Comunicação eletrônica recebida - baixado',
    category: 'OUTROS',
    description: 'Comunicação eletrônica recebida - processo baixado'
  }
];

export async function seedProcessEvents() {
  console.log('🌱 Iniciando seed de eventos processuais...');

  for (const processEvent of processEvents) {
    await prisma.processEvent.upsert({
      where: { code: processEvent.code },
      update: processEvent,
      create: processEvent
    });
  }

  console.log(`✅ ${processEvents.length} eventos processuais criados/atualizados!`);
}

if (require.main === module) {
  seedProcessEvents()
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
