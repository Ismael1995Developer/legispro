/**
 * Etapa 2 (Customer Experience) — vocabulário jurídico apresentado ao cliente.
 *
 * O cliente vê nomes do que ele recebe, não de fornecedores ou integrações:
 * - DJEN  → "Publicações judiciais" (consulta por OAB incluída no plano);
 * - SIJ   → "Monitoramento jurídico" (módulo contratado ou adicional);
 * - sincronização SIJ → "Atualização do monitoramento";
 * - dados do provedor → "Informações processuais".
 *
 * Os nomes técnicos continuam no backend, nas integrações, na auditoria
 * (ações `DJEN_*`/`SIJ_*`), nas variáveis de ambiente e na Gestão SaaS da
 * LeadForge. A fonte original segue disponível para conferência jurídica em
 * `FONTE_PUBLICACOES_JUDICIAIS` (ex.: rodapé "Fonte").
 *
 * Teste de regressão: `termos-juridicos.test.ts` impede que "DJEN"/"SIJ"
 * voltem a aparecer como texto nas telas do cliente.
 */

export const TERMOS = {
  /** DJEN: consulta das comunicações por OAB, incluída em todo plano. */
  publicacoes: "Publicações judiciais",
  /** SIJ: módulo contratado (Plus/Premium) ou adicional (Basic). */
  monitoramento: "Monitoramento jurídico",
  /** Rodada de importação do SIJ (cron ou "atualizar agora"). */
  atualizacaoMonitoramento: "Atualização do monitoramento",
  /** Dados vindos do fornecedor. */
  informacoesProcessuais: "Informações processuais",
  /** Processos com OAB acompanhada no monitoramento. */
  processosMonitorados: "Processos monitorados",
  /** Publicações/intimações recebidas e ainda não tratadas. */
  novasComunicacoes: "Novas comunicações judiciais",
  ultimaAtualizacao: "Última atualização",
  consultandoPublicacoes: "Consultando publicações judiciais…",
} as const;

/**
 * Fonte oficial das publicações judiciais, para conferência jurídica. É o
 * único lugar das telas do cliente em que o nome do diário aparece — como
 * citação da fonte, não como nome do recurso.
 */
export const FONTE_PUBLICACOES_JUDICIAIS =
  "Diário de Justiça Eletrônico Nacional (DJEN), do CNJ";

/** Situação do monitoramento jurídico de uma OAB (`MonitoredOab.sijStatus`). */
export type SituacaoMonitoramento =
  | "NONE"
  | "REQUESTED"
  | "REGISTERED"
  | "ACTIVE"
  | "SUSPENDED";

/**
 * Rótulo da situação do monitoramento. Só ACTIVE diz "monitorada": antes da
 * confirmação da plataforma a tela nunca promete acompanhamento.
 */
export const SITUACAO_MONITORAMENTO: Record<SituacaoMonitoramento, string> = {
  NONE: "Monitoramento não solicitado",
  REQUESTED: "Monitoramento: pedido enviado, aguardando cadastro",
  REGISTERED: "Monitoramento: cadastrada, aguardando ativação",
  ACTIVE: "Monitoramento: monitorada",
  SUSPENDED: "Monitoramento: suspenso",
};

/**
 * Mensagem ao cliente para uma falha do fornecedor do monitoramento. O texto
 * técnico (`SijApiError.message`) continua nos logs e na Gestão SaaS.
 */
export function mensagemFalhaMonitoramento(code: string): string {
  switch (code) {
    case "AUTH":
      return "O acesso ao monitoramento jurídico precisa ser revisto pela equipe LegisPro. Fale com o suporte.";
    case "RATE_LIMIT":
      return "O monitoramento jurídico recebeu muitas consultas agora. Tente novamente em alguns minutos.";
    case "UPSTREAM":
      return "O serviço de monitoramento jurídico está indisponível no momento. Tente novamente mais tarde.";
    default:
      return "Não foi possível consultar o monitoramento jurídico agora. Tente novamente ou fale com o suporte.";
  }
}
