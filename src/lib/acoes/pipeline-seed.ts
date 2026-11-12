/**
 * Feature-025.1 — semeadura dos fluxos (pipelines) e etapas de UM escritório.
 *
 * `ensureTenantPipelines` é idempotente e só toca o escritório recebido:
 *  - garante o fluxo GERAL e as etapas padrão (só se o escritório não tem
 *    nenhuma etapa — nunca recria o que o administrador apagou);
 *  - se o escritório é novo (nenhum fluxo antes), semeia os fluxos por área
 *    (Trabalhista, Previdenciário, Família, Cível, Criminal), sugestões editáveis.
 * Chamada na provisão do escritório e, por segurança, por `getGeneralPipelineId`
 * quando o GERAL não existe (escritório antigo/criado por outro caminho).
 */
import type { DbClient } from "@/lib/db-transaction";
import { runInTransaction } from "@/lib/db-transaction";
import { GENERAL_PIPELINE_KEY } from "./pipelines";

interface StageSeed {
  key: string;
  name: string;
  color: string;
  closing?: boolean;
}

export const GENERAL_STAGE_SEEDS: StageSeed[] = [
  { key: "NOVA", name: "Nova", color: "slate" },
  { key: "PROTOCOLAR_INICIAL", name: "Protocolar inicial", color: "rose" },
  { key: "ANALISE", name: "Análise", color: "blue" },
  {
    key: "DOCUMENTOS_PENDENTES",
    name: "Documentos pendentes",
    color: "amber",
  },
  { key: "EM_PREPARACAO", name: "Em preparação", color: "violet" },
  { key: "PROTOCOLADA", name: "Protocolada", color: "indigo" },
  { key: "EM_ANDAMENTO", name: "Em andamento", color: "cyan" },
  { key: "AGUARDANDO_CLIENTE", name: "Aguardando cliente", color: "orange" },
  { key: "CONCLUIDA", name: "Concluída", color: "green", closing: true },
  { key: "CANCELADA", name: "Cancelada", color: "red" },
];

interface AreaPipelineSeed {
  key: string;
  name: string;
  area: string;
  kind: string;
  sortOrder: number;
  isDefaultForArea: boolean;
  stages: StageSeed[];
}

const END: StageSeed[] = [
  { key: "CONCLUIDA", name: "Encerrado", color: "green", closing: true },
  { key: "CANCELADA", name: "Cancelada", color: "gray" },
];
const NOVA: StageSeed = {
  key: "NOVA",
  name: "Atendimento e análise",
  color: "slate",
};
const JUDICIAL_START: StageSeed[] = [
  NOVA,
  { key: "PROTOCOLAR_INICIAL", name: "Preparação da inicial", color: "amber" },
  { key: "PROTOCOLADA", name: "Ajuizamento", color: "blue" },
];

export const AREA_PIPELINE_SEEDS: AreaPipelineSeed[] = [
  {
    key: "TRABALHISTA_JUDICIAL",
    name: "Trabalhista — Judicial",
    area: "trabalhista",
    kind: "JUDICIAL",
    sortOrder: 10,
    isDefaultForArea: true,
    stages: [
      ...JUDICIAL_START,
      { key: "CONHECIMENTO", name: "Conhecimento", color: "indigo" },
      { key: "SENTENCA", name: "Sentença", color: "violet" },
      { key: "RECURSOS", name: "Recursos", color: "orange" },
      {
        key: "LIQUIDACAO_EXECUCAO",
        name: "Liquidação e execução",
        color: "cyan",
      },
      ...END,
    ],
  },
  {
    key: "TRABALHISTA_PRE",
    name: "Trabalhista — Pré-processual",
    area: "trabalhista",
    kind: "PRE_PROCESSUAL",
    sortOrder: 20,
    isDefaultForArea: false,
    stages: [
      NOVA,
      { key: "DOCUMENTOS", name: "Documentos", color: "amber" },
      {
        key: "NEGOCIACAO",
        name: "Negociação extrajudicial",
        color: "indigo",
      },
      ...END,
    ],
  },
  {
    key: "PREVIDENCIARIO_ADMINISTRATIVO",
    name: "Previdenciário — Administrativo",
    area: "previdenciario",
    kind: "ADMINISTRATIVO",
    sortOrder: 30,
    isDefaultForArea: true,
    stages: [
      NOVA,
      { key: "DOCUMENTOS", name: "Documentos", color: "amber" },
      { key: "REQUERIMENTO", name: "Requerimento no INSS", color: "blue" },
      { key: "EM_ANALISE", name: "Em análise no INSS", color: "indigo" },
      { key: "DECISAO", name: "Decisão", color: "violet" },
      {
        key: "RECURSO_ADMINISTRATIVO",
        name: "Recurso administrativo",
        color: "orange",
      },
      ...END,
    ],
  },
  {
    key: "PREVIDENCIARIO_JUDICIAL",
    name: "Previdenciário — Judicial",
    area: "previdenciario",
    kind: "JUDICIAL",
    sortOrder: 40,
    isDefaultForArea: false,
    stages: [
      ...JUDICIAL_START,
      { key: "CONHECIMENTO", name: "Instrução", color: "indigo" },
      { key: "SENTENCA", name: "Sentença", color: "violet" },
      { key: "RECURSOS", name: "Recursos", color: "orange" },
      { key: "CUMPRIMENTO", name: "Cumprimento de sentença", color: "cyan" },
      ...END,
    ],
  },
  {
    key: "FAMILIA_JUDICIAL",
    name: "Família — Judicial",
    area: "familia",
    kind: "JUDICIAL",
    sortOrder: 50,
    isDefaultForArea: true,
    stages: [
      ...JUDICIAL_START,
      { key: "CONCILIACAO", name: "Conciliação / mediação", color: "indigo" },
      { key: "INSTRUCAO", name: "Instrução", color: "violet" },
      { key: "SENTENCA", name: "Sentença", color: "orange" },
      { key: "CUMPRIMENTO", name: "Cumprimento", color: "cyan" },
      ...END,
    ],
  },
  {
    key: "CIVEL_JUDICIAL",
    name: "Cível — Judicial",
    area: "civil",
    kind: "JUDICIAL",
    sortOrder: 60,
    isDefaultForArea: true,
    stages: [
      ...JUDICIAL_START,
      { key: "CONHECIMENTO", name: "Conhecimento", color: "indigo" },
      { key: "SENTENCA", name: "Sentença", color: "violet" },
      { key: "RECURSOS", name: "Recursos", color: "orange" },
      { key: "CUMPRIMENTO", name: "Cumprimento de sentença", color: "cyan" },
      ...END,
    ],
  },
  {
    key: "CRIMINAL",
    name: "Criminal",
    area: "criminal",
    kind: "JUDICIAL",
    sortOrder: 70,
    isDefaultForArea: true,
    stages: [
      NOVA,
      {
        key: "DEFESA_PREVIA",
        name: "Inquérito / defesa prévia",
        color: "amber",
      },
      { key: "INSTRUCAO", name: "Instrução", color: "indigo" },
      { key: "SENTENCA", name: "Sentença", color: "violet" },
      { key: "RECURSOS", name: "Recursos", color: "orange" },
      { key: "EXECUCAO_PENAL", name: "Execução penal", color: "cyan" },
      ...END,
    ],
  },
];

export async function ensureTenantPipelines(
  db: DbClient,
  tenantId: string,
): Promise<{ generalPipelineId: number; seededAreas: boolean }> {
  return runInTransaction(db, async (tx) => {
    const fresh =
      (await tx.legalActionPipeline.count({ where: { tenantId } })) === 0;

    let general = await tx.legalActionPipeline.findFirst({
      where: { tenantId, key: GENERAL_PIPELINE_KEY },
      select: { id: true },
    });
    if (!general) {
      general = await tx.legalActionPipeline.create({
        data: {
          tenantId,
          key: GENERAL_PIPELINE_KEY,
          name: "Geral",
          kind: "GERAL",
          sortOrder: 0,
        },
        select: { id: true },
      });
    }

    const hasStages =
      (await tx.legalActionStage.count({ where: { tenantId } })) > 0;
    if (!hasStages) {
      await tx.legalActionStage.createMany({
        data: GENERAL_STAGE_SEEDS.map((stage, index) => ({
          tenantId,
          pipelineId: general!.id,
          key: stage.key,
          name: stage.name,
          color: stage.color,
          sortOrder: (index + 1) * 10,
          isClosing: stage.closing ?? false,
        })),
        skipDuplicates: true,
      });
    }

    if (fresh) {
      for (const seed of AREA_PIPELINE_SEEDS) {
        const pipeline = await tx.legalActionPipeline.create({
          data: {
            tenantId,
            key: seed.key,
            name: seed.name,
            area: seed.area,
            kind: seed.kind,
            sortOrder: seed.sortOrder,
            isDefaultForArea: seed.isDefaultForArea,
          },
          select: { id: true },
        });
        await tx.legalActionStage.createMany({
          data: seed.stages.map((stage, index) => ({
            tenantId,
            pipelineId: pipeline.id,
            key: stage.key,
            name: stage.name,
            color: stage.color,
            sortOrder: (index + 1) * 10,
            isClosing: stage.closing ?? false,
          })),
        });
      }
    }
    return { generalPipelineId: general.id, seededAreas: fresh };
  });
}
