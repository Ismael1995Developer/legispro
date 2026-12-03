/**
 * Guia Inteligente — catálogo de orientações.
 *
 * Dado puro (sem "use client", sem banco): o servidor valida contra ele o que
 * grava, e as telas o usam para mostrar o balão e a lista de Configurações →
 * Aprendizado. Como acrescentar uma orientação: docs/legispro/GUIA-INTELIGENTE.md.
 *
 * Regras de conteúdo:
 * - texto curto, em português do escritório (sem "DJEN"/"SIJ" nas telas: ver
 *   `termos-juridicos.ts`);
 * - é APRENDIZADO, nunca termo obrigatório nem consentimento legal: esses têm
 *   fluxo e registro próprios e não entram aqui;
 * - `version`: subir quando o texto mudar de modo que valha reapresentar;
 *   quem já deu "Entendi" na versão anterior volta a ver a nova.
 */

import type { ModuleKey } from "@/lib/modules/catalog";

export const GUIDE_AREAS = {
  permissoes: "Permissões e escopos",
  departamentos: "Departamentos e gestores",
  responsabilidade: "Responsabilidade de clientes e processos",
  oab: "Distribuição por OAB",
  monitoramento: "Monitoramento jurídico",
  acoes: "Gestão de ações",
  plano: "Plano, limites e extras",
} as const;

export type GuideArea = keyof typeof GUIDE_AREAS;

export interface GuideDefinition {
  /** Identificador estável (`area.assunto`). Nunca reutilizar para outro assunto. */
  readonly key: string;
  readonly version: number;
  readonly area: GuideArea;
  /** Título curto do balão e do ícone de ajuda. */
  readonly title: string;
  /** Parágrafos do balão (texto puro). */
  readonly body: readonly string[];
  /**
   * Módulo do plano de que a orientação depende. Quando o escritório passa a
   * ter o módulo (upgrade), a orientação é reapresentada, mesmo que alguém
   * já a tenha visto antes (ver `presentGuidesForNewModules`).
   */
  readonly requiresModule?: ModuleKey;
}

const KEY_PATTERN = /^[a-z]+(\.[a-z0-9]+(-[a-z0-9]+)*)+$/;

/** Ordem = ordem da lista em Configurações → Aprendizado. */
export const GUIDES: readonly GuideDefinition[] = [
  {
    key: "permissoes.escopos",
    version: 1,
    area: "permissoes",
    title: "O que é o escopo de uma permissão",
    body: [
      "A permissão diz o que a pessoa pode fazer. O escopo diz sobre quais registros.",
      "Próprio: só o que está atribuído a ela. Departamento: o que é dos departamentos dela ou que ela gere. Equipe: o dela e o de quem está abaixo na hierarquia. Escritório: tudo o que a permissão alcança.",
      "Permissão não abre o que está ligado a outro recurso: ver um cliente não libera o financeiro dele.",
    ],
  },
  {
    key: "departamentos.gestores",
    version: 1,
    area: "departamentos",
    title: "Departamento principal e gestor",
    body: [
      "O departamento principal recebe os cadastros de quem não tem departamento. Cada escritório tem um só, e ele não pode ser desativado.",
      "O gestor vê o departamento que administra, mesmo sem ser membro. Os membros não herdam a visão do gestor.",
      "Uma pessoa pode estar em vários departamentos, e um gestor pode cuidar de vários.",
    ],
  },
  {
    key: "responsabilidade.cadastro",
    version: 1,
    area: "responsabilidade",
    title: "Departamento e responsável",
    body: [
      "Todo cliente e todo processo têm um departamento responsável. É ele que organiza quem enxerga o quê.",
      "O responsável individual é opcional e não substitui o departamento.",
      "Trocar o departamento ou o responsável fica registrado. Transferir o cliente não move os processos dele.",
    ],
  },
  {
    key: "responsabilidade.a-confirmar",
    version: 1,
    area: "responsabilidade",
    title: "Departamento a confirmar",
    body: [
      "Registros antigos sem vínculo foram colocados no departamento principal e marcados como a confirmar.",
      "Enquanto não forem confirmados, só quem vê todo o escritório os enxerga. Para confirmar, use Transferir e escolha o departamento certo.",
    ],
  },
  {
    key: "oab.distribuicao",
    version: 1,
    area: "oab",
    requiresModule: "sij",
    title: "Para onde vão as publicações de cada OAB",
    body: [
      "Cada OAB pode ter um departamento de destino e um responsável padrão. As publicações novas já chegam distribuídas.",
      "Se a OAB não tiver destino válido, vale o departamento principal (quando esta opção está ligada).",
      "Mudar o destino vale só para o que chegar depois. O que já chegou não muda de departamento.",
    ],
  },
  {
    key: "monitoramento.processos-identificados",
    version: 1,
    area: "monitoramento",
    requiresModule: "sij",
    title: "Publicações e processos identificados",
    body: [
      "As publicações vêm das OABs que o escritório monitora. Quando citam um processo ainda não cadastrado, ele aparece como processo identificado.",
      "Nada é cadastrado sozinho: você confere e decide. Publicações ligadas a um processo seguem o acesso daquele processo.",
    ],
  },
  {
    key: "acoes.quadro",
    version: 1,
    area: "acoes",
    title: "Quadro de ações",
    body: [
      "Cada ação está em uma etapa do fluxo da sua área. Arraste o cartão para outra etapa para avançar.",
      "Você só vê as ações que o seu acesso permite. Ação ligada a processo exige também acesso ao processo.",
    ],
  },
  {
    key: "plano.limites",
    version: 1,
    area: "plano",
    title: "Limites do plano",
    body: [
      "Cada plano inclui uma quantidade de usuários, processos ativos, armazenamento e OABs. A barra mostra quanto já foi usado.",
      "Ao chegar no limite, o sistema não apaga nada nem tira o acesso de ninguém: só impede de adicionar mais. Arquivar processos ou desativar usuários libera espaço.",
    ],
  },
  {
    key: "plano.extras",
    version: 1,
    area: "plano",
    title: "Recursos extras",
    body: [
      "Um recurso extra soma ao que o plano já inclui, por exemplo mais um usuário ou mais espaço. O valor e a periodicidade vêm da LeadForge.",
      "O extra só aparece como ativo depois da confirmação do pagamento. Se ele estiver marcado para começar na renovação, o limite aumenta nessa data.",
    ],
  },
  {
    key: "plano.upgrade",
    version: 1,
    area: "plano",
    title: "Upgrade de plano",
    body: [
      "Na comparação você vê o que cada plano inclui. Ao escolher, uma confirmação mostra o valor antes de abrir o checkout, e nada é cobrado até você concluir lá.",
      "Se o escritório tem isenção de cobrança, ela vale para o plano concedido. Mudar de plano exige nova autorização da equipe.",
    ],
  },
];

const BY_ID = new Map(GUIDES.map((g) => [`${g.key}@${g.version}`, g]));

/** Identificador composto usado no estado do cliente: `chave@versão`. */
export function guideId(key: string, version: number): string {
  return `${key}@${version}`;
}

export function findGuide(
  key: string,
  version: number,
): GuideDefinition | undefined {
  return BY_ID.get(guideId(key, version));
}

/** Versão mais recente de cada chave (a que as telas mostram). */
export function currentGuides(): GuideDefinition[] {
  const latest = new Map<string, GuideDefinition>();
  for (const g of GUIDES) {
    const seen = latest.get(g.key);
    if (!seen || g.version > seen.version) latest.set(g.key, g);
  }
  return [...latest.values()];
}

export function isValidGuideKey(key: string): boolean {
  return KEY_PATTERN.test(key);
}
