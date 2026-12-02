/**
 * Etapa 3A — consulta por CNJ para o cadastro de processo.
 *
 * Só lê dados locais que o escritório já tem e pode ver:
 * - `Process` do próprio escritório (duplicidade);
 * - `CourtPublication` do próprio escritório: as comunicações já entregues
 *   pelo Monitoramento jurídico (Bloco A). A caixa central da plataforma
 *   (`SijInboxItem`) nunca é lida aqui.
 *
 * Não chama nenhum fornecedor, não dispara sincronização nem retroativo e
 * não cria prazo. Campo sem fonte fica "não informado". Comunicação sigilosa
 * não fornece valor nem texto: só aparece como existente.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { DbClient } from "@/lib/db-transaction";
import { formatCnj, isValidCnj, onlyDigits } from "./cnj";
import {
  PUBLICATION_CATEGORY_LABELS,
  isPublicationCategory,
} from "@/lib/publicacoes/classify";
import { extractProcessValues } from "@/lib/publicacoes/values";
import { linkPublication } from "@/lib/publicacoes/repository";
import {
  buildProcessPrefill,
  tribunalFromCnj,
} from "@/lib/publicacoes/prefill";
import {
  comparableFieldValue,
  type FieldSource,
  type FieldSources,
  type SourcedField,
} from "./field-sources";

/** Quantas comunicações a consulta lê (as mais recentes). */
const MAX_COMMUNICATIONS = 50;
/** Quantas comunicações a resposta lista. */
const MAX_LISTED = 20;

/** Tamanho máximo aceito pelo formulário (validation.ts). */
const MAX_LENGTH: Partial<Record<SourcedField, number>> = {
  tribunal: 40,
  court: 180,
  classe: 180,
};

export interface CnjSuggestion {
  value: string;
  source: Omit<FieldSource, "registradoEm">;
  /** Trecho do texto (valor da causa): a pessoa confere antes de usar. */
  excerpt?: string;
  /** Não é preenchido sozinho; a pessoa escolhe usar. */
  requiresConfirmation?: boolean;
}

export interface CnjCommunication {
  id: number;
  availableAt: string; // YYYY-MM-DD
  categoryLabel: string;
  tipoComunicacao: string | null;
  orgao: string | null;
  sigilosa: boolean;
  linked: boolean;
}

export interface CnjLookupResult {
  cnj: string;
  /** Já cadastrado no escritório. `id` nulo: fora do escopo de quem consulta. */
  existing: { id: number | null } | null;
  suggestions: Partial<Record<SourcedField, CnjSuggestion>>;
  /** Campos pedidos que as fontes locais não informam. */
  missing: string[];
  communications: CnjCommunication[];
  communicationsTotal: number;
  hasSigilosa: boolean;
  /** Última vez que uma comunicação deste CNJ chegou ou foi atualizada. */
  updatedAt: string | null;
  /** A5.1B: destino sugerido pela distribuição da OAB (a pessoa confirma). */
  distribution: {
    departmentId: number | null;
    responsibleUserId: number | null;
  } | null;
}

export class CnjLookupError extends Error {
  status = 400;
}

/** Campos da Etapa 3A sem fonte local hoje (DATA-MAPPING.md). */
const ALWAYS_MISSING = [
  "Assunto",
  "Instância",
  "Partes",
  "Data de distribuição",
];

const publicationSelect = {
  id: true,
  availableAt: true,
  lastSeenAt: true,
  provider: true,
  tribunal: true,
  orgao: true,
  classe: true,
  tipoComunicacao: true,
  category: true,
  text: true,
  processId: true,
} satisfies Prisma.CourtPublicationSelect;

type PublicationRow = Prisma.CourtPublicationGetPayload<{
  select: typeof publicationSelect;
}>;

function clean(field: SourcedField, value: string | null): string | null {
  const text = value?.replace(/\s+/g, " ").trim();
  if (!text) return null;
  const max = MAX_LENGTH[field];
  return max ? text.slice(0, max) : text;
}

function fromPublication(row: PublicationRow): CnjSuggestion["source"] {
  return {
    origem: "MONITORAMENTO",
    provedor: row.provider,
    publicacaoId: row.id,
    disponibilizadaEm: row.availableAt.toISOString().slice(0, 10),
  };
}

/** Sugestões a partir do número e das comunicações (mais recente primeiro). */
export function buildSuggestions(
  digits: string,
  rows: PublicationRow[],
): Partial<Record<SourcedField, CnjSuggestion>> {
  const suggestions: Partial<Record<SourcedField, CnjSuggestion>> = {};
  const open = rows.filter((row) => row.category !== "SIGILOSO");

  const pick = (
    field: SourcedField,
    read: (row: PublicationRow) => string | null,
  ) => {
    for (const row of open) {
      const value = clean(field, read(row));
      if (value) {
        suggestions[field] = { value, source: fromPublication(row) };
        return;
      }
    }
  };
  pick("tribunal", (row) => row.tribunal?.toUpperCase() ?? null);
  pick("court", (row) => row.orgao);
  pick("classe", (row) => row.classe);

  const byNumber = { origem: "NUMERO_CNJ" } as const;
  if (!suggestions.tribunal) {
    const tribunal = tribunalFromCnj(digits);
    if (tribunal) suggestions.tribunal = { value: tribunal, source: byNumber };
  }
  const prefill = buildProcessPrefill({
    processNumber: digits,
    orgao: null,
    classe: null,
  });
  if (prefill?.state) {
    suggestions.state = { value: prefill.state, source: byNumber };
  }
  if (prefill?.area) {
    suggestions.area = {
      value: prefill.area,
      source: byNumber,
      requiresConfirmation: true,
    };
  }

  for (const row of open) {
    const causa = extractProcessValues(row.text).find(
      (v) => v.kind === "CAUSA",
    );
    if (causa) {
      suggestions.claimValue = {
        value: causa.amount,
        source: fromPublication(row),
        excerpt: causa.excerpt,
        requiresConfirmation: true,
      };
      break;
    }
  }
  return suggestions;
}

function missingFields(
  suggestions: Partial<Record<SourcedField, CnjSuggestion>>,
): string[] {
  const missing = [...ALWAYS_MISSING];
  if (!suggestions.court) missing.unshift("Órgão julgador");
  if (!suggestions.classe) missing.unshift("Classe processual");
  if (!suggestions.tribunal) missing.unshift("Tribunal");
  if (!suggestions.claimValue) missing.push("Valor da causa");
  return missing;
}

async function loadPublications(
  tenantId: string,
  digits: string,
  db: DbClient,
  /** A5.1B: escopo de quem consulta (as mesmas comunicações da caixa). */
  publicationScope?: Prisma.CourtPublicationWhereInput,
): Promise<PublicationRow[]> {
  return db.courtPublication.findMany({
    where: {
      tenantId,
      processNumber: digits,
      ...(publicationScope ? { AND: [publicationScope] } : {}),
    },
    orderBy: [{ availableAt: "desc" }, { id: "desc" }],
    take: MAX_COMMUNICATIONS,
    select: publicationSelect,
  });
}

/** Normaliza e valida o CNJ recebido; lança 400 com a mensagem do motivo. */
export function requireValidCnj(input: string | null | undefined): string {
  const digits = onlyDigits(input);
  if (digits.length !== 20) {
    throw new CnjLookupError("Número CNJ deve ter 20 dígitos");
  }
  if (!isValidCnj(digits)) {
    throw new CnjLookupError(
      "Número CNJ inválido: o dígito verificador não confere. Confira o número.",
    );
  }
  return digits;
}

/**
 * Consulta para o formulário. `scopeWhere` é o filtro de escopo de quem
 * consulta: um processo existente fora do escopo é informado sem o link.
 */
export async function lookupProcessByCnj(
  tenantId: string,
  input: string,
  scopeWhere: Prisma.ProcessWhereInput | undefined,
  db: DbClient = prisma,
  publicationScope?: Prisma.CourtPublicationWhereInput,
): Promise<CnjLookupResult> {
  const digits = requireValidCnj(input);
  const base: CnjLookupResult = {
    cnj: formatCnj(digits),
    existing: null,
    suggestions: {},
    missing: [],
    communications: [],
    communicationsTotal: 0,
    hasSigilosa: false,
    updatedAt: null,
    distribution: null,
  };

  const existing = await db.process.findFirst({
    where: { tenantId, processNumber: digits },
    select: { id: true },
  });
  if (existing) {
    const visible = scopeWhere
      ? await db.process.findFirst({
          where: { AND: [{ id: existing.id, tenantId }, scopeWhere] },
          select: { id: true },
        })
      : existing;
    // Já cadastrado: nada de dado novo, só o aviso (e o link, se puder ver).
    return { ...base, existing: { id: visible ? existing.id : null } };
  }

  const [rows, total, discovery] = await Promise.all([
    loadPublications(tenantId, digits, db, publicationScope),
    db.courtPublication.count({
      where: {
        tenantId,
        processNumber: digits,
        ...(publicationScope ? { AND: [publicationScope] } : {}),
      },
    }),
    db.processDiscovery.findFirst({
      where: { tenantId, processNumber: digits },
      select: {
        routing: true,
        departmentId: true,
        responsibleUserId: true,
        department: { select: { isActive: true } },
      },
    }),
  ]);
  // Só o destino decidido (OAB ou pessoa) e com departamento ativo; conflito
  // (REVISAO) não sugere nada. Nunca vale sem comunicação visível.
  const distribution =
    rows.length > 0 &&
    discovery &&
    (discovery.routing === "OAB" || discovery.routing === "MANUAL") &&
    discovery.department?.isActive
      ? {
          departmentId: discovery.departmentId,
          responsibleUserId: discovery.responsibleUserId,
        }
      : null;
  const suggestions = buildSuggestions(digits, rows);
  const updatedAt = rows.reduce<Date | null>(
    (max, row) => (!max || row.lastSeenAt > max ? row.lastSeenAt : max),
    null,
  );

  return {
    ...base,
    suggestions,
    missing: missingFields(suggestions),
    communications: rows.slice(0, MAX_LISTED).map((row) => {
      const sigilosa = row.category === "SIGILOSO";
      return {
        id: row.id,
        availableAt: row.availableAt.toISOString().slice(0, 10),
        categoryLabel: isPublicationCategory(row.category)
          ? PUBLICATION_CATEGORY_LABELS[row.category]
          : row.category,
        tipoComunicacao: sigilosa ? null : row.tipoComunicacao,
        orgao: sigilosa ? null : row.orgao,
        sigilosa,
        linked: row.processId !== null,
      };
    }),
    communicationsTotal: total,
    hasSigilosa: rows.some((row) => row.category === "SIGILOSO"),
    updatedAt: updatedAt?.toISOString() ?? null,
    distribution,
  };
}

/**
 * Origem dos campos no momento de gravar. O servidor refaz a consulta e só
 * registra a origem de um campo que a pessoa aceitou **e** cujo valor enviado
 * é igual ao da fonte. Valor alterado ou campo não aceito fica manual.
 */
export async function resolveFieldSources(
  tenantId: string,
  processNumber: string | null | undefined,
  submitted: Partial<Record<SourcedField, unknown>>,
  accepted: readonly SourcedField[],
  db: DbClient = prisma,
  now: Date = new Date(),
): Promise<FieldSources | null> {
  const digits = onlyDigits(processNumber);
  if (!accepted.length || !isValidCnj(digits)) return null;
  const rows = await loadPublications(tenantId, digits, db);
  const suggestions = buildSuggestions(digits, rows);
  const sources: FieldSources = {};
  for (const field of accepted) {
    const suggestion = suggestions[field];
    if (!suggestion) continue;
    if (
      comparableFieldValue(field, submitted[field]) !==
      comparableFieldValue(field, suggestion.value)
    ) {
      continue;
    }
    sources[field] = { ...suggestion.source, registradoEm: now.toISOString() };
  }
  return Object.keys(sources).length ? sources : null;
}

/**
 * Vincula ao processo recém-cadastrado as comunicações do mesmo CNJ que
 * ainda estão sem processo e abertas (NOVA). Reaproveita o vínculo da caixa
 * (`linkPublication`: regras, valores a conferir e auditoria). Triagem já
 * feita não é tocada. Não cria prazo.
 */
export async function linkReceivedCommunications(
  tenantId: string,
  processId: number,
  processNumber: string,
  actorId: number,
  db: DbClient = prisma,
): Promise<number> {
  const digits = onlyDigits(processNumber);
  if (digits.length !== 20) return 0;
  const open = await db.courtPublication.findMany({
    where: { tenantId, processNumber: digits, processId: null, status: "NOVA" },
    select: { id: true },
    orderBy: { availableAt: "asc" },
  });
  for (const row of open) {
    await linkPublication(row.id, processId, tenantId, actorId, db);
  }
  return open.length;
}
