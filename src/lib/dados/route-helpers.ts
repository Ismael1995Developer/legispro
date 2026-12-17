/** Helpers compartilhados pelas rotas de `/api/painel/dados/*`. */
import { NextResponse } from "next/server";
import { ApiInputError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import {
  ENTITY_SLUGS,
  SLUG_TO_ENTITY,
  isEntitySlug,
  type EntityKind,
} from "./types";
import { ALLOWED_UPLOAD_MIME } from "./limits";
import {
  assertResourceEnabled,
  type TenantModules,
} from "@/lib/modules/entitlements";

export { ENTITY_SLUGS };

export class DadosNotFoundError extends Error {
  status = 404;
}

export function resolveEntityFromSlug(slug: string): EntityKind {
  if (!isEntitySlug(slug)) {
    throw new ApiInputError(
      `Entidade inválida: "${slug}". Use ${Object.values(ENTITY_SLUGS).join(", ")}.`,
    );
  }
  return SLUG_TO_ENTITY[slug];
}

/** Recurso de permissão (e de plano) de cada entidade importável. */
export const ENTITY_RESOURCE: Record<EntityKind, string> = {
  Client: "clients",
  Process: "processes",
  Agreement: "agreements",
};

/**
 * O plano do escritório inclui o módulo da entidade? Sem isto, a importação
 * e a exportação em massa davam acesso a Processos e Acordos a quem só tem o
 * Essencial. Lança 403 com o nome do módulo.
 */
export function assertEntityModule(
  tenant: { modules: TenantModules },
  entityType: EntityKind,
): void {
  assertResourceEnabled(tenant.modules, ENTITY_RESOURCE[entityType]);
}

/** A importação completa (Clientes + Processos + Acordos) exige os três. */
export function assertFullBaseModules(tenant: {
  modules: TenantModules;
}): void {
  for (const entity of Object.keys(ENTITY_RESOURCE) as EntityKind[]) {
    assertEntityModule(tenant, entity);
  }
}

export function xlsxResponse(buffer: Buffer, fileName: string): NextResponse {
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": ALLOWED_UPLOAD_MIME,
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}

/**
 * Carrega o lote e garante que pertence à entidade da rota (evita um
 * /clientes/importar/7 ler um lote de Processos).
 *
 * Fase 1.2F (AUD-4) — filtra pela coluna `tenantId` real do lote (já existia
 * no schema desde a Fase 1.1). A MT-4 tinha usado uma mitigação interina via
 * membership do criador (`userId`) — a auditoria final provou que ela tinha
 * um furo real: um usuário MULTI-MEMBERSHIP (membro de dois tenants)
 * enxergava o próprio lote em qualquer um dos dois, mesmo tendo criado o
 * lote operando como o outro tenant. Lotes antigos (criados antes desta
 * correção, com `tenantId: null`) ficam inacessíveis por qualquer tenant —
 * comportamento correto (fail closed), não um bug: nunca existiu um jeito
 * confiável de saber retroativamente qual era o tenant ativo naquele
 * momento (ver docs/legispro/FINAL_MULTITENANCY_AUDIT.md).
 */
export async function requireBatchForEntity(
  batchId: number,
  entityType: EntityKind,
  tenantId: string,
) {
  const batch = await prisma.dataImportBatch.findFirst({
    where: { id: batchId, tenantId },
  });
  if (!batch || batch.entityType !== entityType) {
    throw new DadosNotFoundError("Lote de importação não encontrado.");
  }
  return batch;
}

export function parseBatchId(value: string): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0)
    throw new ApiInputError("ID de lote inválido");
  return id;
}
