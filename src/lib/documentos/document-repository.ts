/**
 * Repositório de documentos gerados (GeneratedDocument) — PostgreSQL/Prisma.
 * `generateDocument` resolve o conteúdo do modelo pelo resolvedor central e
 * persiste o resultado (conteúdo final + snapshot dos valores e da
 * diagramação). O conteúdo gravado nunca é reescrito depois.
 */

import { prisma } from "@/lib/prisma";
import type { GeneratedDocument, Prisma } from "@prisma/client";
import {
  jsonBytes,
  utf8Bytes,
  withStorageReservation,
} from "@/lib/modules/quotas";
import { normalizeBranding } from "./branding";
import { readDocumentIdentity } from "./branding-repository";
import {
  collectAutoValues,
  renderResolvedContent,
  resolveDocumentVariables,
} from "./document-variable-resolver";
import { normalizeFormat } from "./format-options";
import { identityFields, type OfficeIdentity } from "./identidade";
import { LAYOUT_SNAPSHOT_KEY, readLayoutSnapshot } from "./snapshot";
import { loadVariableSources, type ScopeGrant } from "./variable-sources";
import type {
  DocumentType,
  GeneratedDocDTO,
  GeneratedDocListFilters,
  GeneratedDocListResult,
} from "./types";
import type { GenerateDocumentInput } from "./validation";

const PAGE_SIZE = 20;

/** Erro de domínio com status HTTP (convertido por `handleApiError`). */
function httpError(message: string, status: number): Error {
  return Object.assign(new Error(message), { status });
}

const relInclude = {
  client: { select: { name: true } },
  process: { select: { processNumber: true } },
} satisfies Prisma.GeneratedDocumentInclude;

type DocWithRels = GeneratedDocument & {
  client?: { name: string } | null;
  process?: { processNumber: string | null } | null;
};

function toDocDTO(d: DocWithRels): GeneratedDocDTO {
  return {
    id: d.id,
    title: d.title,
    type: d.type as DocumentType,
    content: d.content,
    templateId: d.templateId,
    clientId: d.clientId,
    processId: d.processId,
    clientName: d.client?.name ?? null,
    processNumber: d.process?.processNumber ?? null,
    layout: readLayoutSnapshot(d.data),
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

/**
 * GeneratedDocument é TENANT HERDADO (não tem coluna própria de tenantId —
 * ver docs/legispro/MODELO_DE_DADOS_ATUAL.md): isolado via `client: {
 * tenantId }`, já que `clientId` é obrigatório em todo documento gerado.
 */
export async function listGeneratedDocs(
  filters: GeneratedDocListFilters,
  tenantId: string,
  scopeWhere?: Prisma.GeneratedDocumentWhereInput,
): Promise<GeneratedDocListResult> {
  const page = Math.max(1, filters.page ?? 1);

  const where: Prisma.GeneratedDocumentWhereInput = {
    client: { tenantId },
    ...scopeWhere,
  };
  if (filters.clientId) where.clientId = filters.clientId;
  if (filters.processId) where.processId = filters.processId;
  if (filters.type) where.type = filters.type;

  const [total, rows] = await Promise.all([
    prisma.generatedDocument.count({ where }),
    prisma.generatedDocument.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: relInclude,
    }),
  ]);

  return {
    total,
    page,
    pageSize: PAGE_SIZE,
    documents: rows.map(toDocDTO),
  };
}

export async function getGeneratedDoc(
  id: number,
  tenantId: string,
): Promise<GeneratedDocDTO | null> {
  const d = await prisma.generatedDocument.findFirst({
    where: { id, client: { tenantId } },
    include: relInclude,
  });
  return d ? toDocDTO(d) : null;
}

/**
 * Só o necessário para o escopo RBAC herdar do Processo pai (Rodada RBAC
 * AÇÃO+ESCOPO — "Documentos devem preferencialmente HERDAR acesso do
 * recurso pai"). Consulta separada e enxuta (não reaproveita `relInclude`)
 * porque o DTO público não precisa expor `responsibleLawyerId`.
 */
export async function getGeneratedDocOwner(
  id: number,
  tenantId: string,
): Promise<{
  processResponsibleLawyerId: number | null;
  /** A5.1A: o processo pai inteiro (responsável e departamento). */
  process: {
    responsibleLawyerId: number | null;
    departmentId: number | null;
    departmentSource: string | null;
  };
} | null> {
  const d = await prisma.generatedDocument.findFirst({
    where: { id, client: { tenantId } },
    select: {
      process: {
        select: {
          responsibleLawyerId: true,
          departmentId: true,
          departmentSource: true,
        },
      },
    },
  });
  if (!d) return null;
  return {
    processResponsibleLawyerId: d.process?.responsibleLawyerId ?? null,
    process: d.process ?? {
      responsibleLawyerId: null,
      departmentId: null,
      departmentSource: null,
    },
  };
}

/**
 * Gera (e persiste) um documento: carrega modelo + cliente (+ processo,
 * honorários e advogado(a)), resolve as variáveis pelo resolvedor central e
 * grava o conteúdo final + snapshot (valores usados e diagramação).
 *
 * Fase 1.2O: modelo/cliente/processo precisam pertencer ao MESMO tenant.
 * DECOUPLE-DOC-01: `tenantId` é obrigatório (nunca cai num `{ id }` sem
 * tenant). Gerador profissional: cliente e processo também precisam estar no
 * ESCOPO de quem emite, e a emissão é recusada (422) enquanto faltar
 * variável obrigatória — nada é inventado para completar o documento.
 */
export interface GenerateDocumentContext {
  tenantId: string;
  userId?: number;
  clients: ScopeGrant | null;
  processes: ScopeGrant | null;
  now?: Date;
}

export async function generateDocument(
  input: GenerateDocumentInput,
  ctx: GenerateDocumentContext,
): Promise<GeneratedDocDTO> {
  const { tenantId } = ctx;
  const template = await prisma.documentTemplate.findFirst({
    where: { id: input.templateId, tenantId },
  });
  if (!template) throw httpError("Modelo não encontrado.", 404);

  const identity = await readDocumentIdentity(tenantId);
  const office = identityFields(identity.resolved);
  const loaded = await loadVariableSources({
    tenantId,
    clientId: input.clientId,
    processId: input.processId ?? null,
    lawyerKey: input.lawyerKey ?? null,
    office,
    clients: ctx.clients,
    processes: ctx.processes,
  });

  const resolution = resolveDocumentVariables({
    content: template.content,
    auto: collectAutoValues(loaded.sources, ctx.now),
    manual: input.values,
    clientType: loaded.clientType,
  });
  if (!resolution.canEmit) {
    throw Object.assign(
      httpError(
        "Faltam dados obrigatórios para emitir o documento. Complete os campos indicados.",
        422,
      ),
      { payload: { missingRequired: resolution.missingRequired } },
    );
  }

  const content = renderResolvedContent(template.content, resolution, "final");
  const title =
    input.title?.trim() || `${template.name} — ${loaded.clientName}`;
  const layout = {
    branding: input.branding
      ? normalizeBranding(input.branding, identity.branding)
      : identity.branding,
    format: normalizeFormat(input.format),
    // O timbrado mostra quem assina este documento (o valor revisado no
    // gerador, se houve; senão o(a) advogado(a) resolvido(a)).
    identity: headerIdentity(office, resolution.values, loaded.sources.lawyer),
  };
  const data = { ...resolution.values, [LAYOUT_SNAPSHOT_KEY]: layout };

  const created = await withStorageReservation(
    tenantId,
    // conteúdo + snapshot `data`: os dois ficam gravados e entram na cota
    utf8Bytes(content) + jsonBytes(data),
    (tx) =>
      tx.generatedDocument.create({
        data: {
          title,
          type: template.type,
          content,
          // Objetos tipados (sem índice de string) → JSON do Prisma.
          data: data as unknown as Prisma.InputJsonValue,
          templateId: template.id,
          clientId: input.clientId,
          processId: loaded.processId,
          createdById: ctx.userId ?? null,
        },
        include: relInclude,
      }),
  );

  return toDocDTO(created);
}

/** Nome e OAB do timbrado: sempre do mesmo par (nunca um de cada fonte). */
function headerIdentity(
  office: OfficeIdentity,
  values: Record<string, string>,
  lawyer: { name: string; oab: string } | null,
): OfficeIdentity {
  if (values.nome_advogado && values.oab) {
    return { ...office, lawyerName: values.nome_advogado, oab: values.oab };
  }
  if (lawyer) return { ...office, lawyerName: lawyer.name, oab: lawyer.oab };
  return office;
}

export async function deleteGeneratedDoc(
  id: number,
  tenantId: string,
): Promise<void> {
  await prisma.generatedDocument.deleteMany({
    where: { id, client: { tenantId } },
  });
}
