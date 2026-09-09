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
 * GAP CONHECIDO (Fase 1.2E — MT-4, documentado em
 * docs/legispro/MT4_INTEGRATIONS_SECURITY.md): `DataImportBatch` ainda não
 * tem coluna `tenantId` própria (schema pré-multi-tenant, fora do escopo de
 * migração desta fase). Mitigação interina — nunca definitiva: só aceita o
 * lote se quem o CRIOU (`userId`) for membro ativo do tenant da requisição.
 * Isso bloqueia o caso comum (usuários de tenants diferentes, sem membership
 * compartilhada) mas não é uma garantia completa: um usuário que pertence a
 * mais de um tenant continua enxergando os próprios lotes em qualquer um
 * deles. Correção definitiva exige a migração documentada.
 */
export async function requireBatchForEntity(
  batchId: number,
  entityType: EntityKind,
  tenantId: string,
) {
  const batch = await prisma.dataImportBatch.findUnique({
    where: { id: batchId },
    include: {
      user: {
        select: { tenantMemberships: { where: { tenantId, active: true } } },
      },
    },
  });
  if (
    !batch ||
    batch.entityType !== entityType ||
    // `userId`/`user` são nullable no schema — sem criador identificável não
    // há como confirmar o tenant, então falha fechado (nunca assume posse).
    !batch.user ||
    batch.user.tenantMemberships.length === 0
  ) {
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
