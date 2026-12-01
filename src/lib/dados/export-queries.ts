/**
 * Consultas de exportação — encontram os IDs que casam com os filtros
 * (mesmo vocabulário de filtro das listagens), sem paginação, até um teto de
 * segurança. Reaproveita `getClient`/`getProcessDetail`/`getAgreement` (já
 * existentes) para montar cada linha exportada, em vez de duplicar a
 * construção do DTO.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { saoPauloDateRange } from "@/lib/dashboard/date";

const EXPORT_ROW_CAP = 20_000;

export interface ExportFilters {
  q?: string;
  type?: string;
  status?: string;
  area?: string;
  clientId?: number;
  responsibleId?: number;
  createdFrom?: string;
  createdTo?: string;
  ids?: number[];
}

/**
 * Fase 1.2E (MT-4) — `tenantId` obrigatório em toda consulta de exportação:
 * filtrado ANTES de buscar os IDs, nunca depois de já ter lido linhas de
 * outro tenant. `filters.ids` (exportação de uma seleção específica na tela)
 * também precisa ser interseccionado com o tenant — um id escolhido na UI
 * de outro tenant NUNCA é confiável por si só.
 */
export async function findClientIdsForExport(
  filters: ExportFilters,
  tenantId: string,
  /** A5.1A: escopo de quem exporta (sempre por AND, inclusive nos ids). */
  scopeWhere?: Prisma.ClientWhereInput,
): Promise<number[]> {
  const scoped = scopeWhere ? { AND: [scopeWhere] } : {};
  if (filters.ids?.length) {
    const rows = await prisma.client.findMany({
      where: { id: { in: filters.ids }, tenantId, ...scoped },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  const where: Prisma.ClientWhereInput = { tenantId, ...scoped };
  if (filters.type === "PF" || filters.type === "PJ") where.type = filters.type;
  if (filters.status === "active") where.isActive = true;
  if (filters.status === "inactive") where.isActive = false;
  if (filters.createdFrom || filters.createdTo) {
    where.createdAt = saoPauloDateRange(filters.createdFrom, filters.createdTo);
  }
  if (filters.q) {
    const digits = filters.q.replace(/\D/g, "");
    where.OR = [
      { name: { contains: filters.q, mode: "insensitive" } },
      { email: { contains: filters.q, mode: "insensitive" } },
      ...(digits
        ? [{ cpf: { contains: digits } }, { cnpj: { contains: digits } }]
        : []),
    ];
  }

  const rows = await prisma.client.findMany({
    where,
    select: { id: true },
    orderBy: { id: "asc" },
    take: EXPORT_ROW_CAP,
  });
  return rows.map((r) => r.id);
}

export async function findProcessIdsForExport(
  filters: ExportFilters,
  tenantId: string,
  /** A5.1A: escopo de quem exporta (sempre por AND, inclusive nos ids). */
  scopeWhere?: Prisma.ProcessWhereInput,
): Promise<number[]> {
  const scoped = scopeWhere ? { AND: [scopeWhere] } : {};
  if (filters.ids?.length) {
    const rows = await prisma.process.findMany({
      where: { id: { in: filters.ids }, tenantId, ...scoped },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  const where: Prisma.ProcessWhereInput = { tenantId, ...scoped };
  if (filters.area) where.area = filters.area;
  if (filters.status) where.status = filters.status;
  if (filters.clientId) where.clientId = filters.clientId;
  if (filters.createdFrom || filters.createdTo) {
    where.createdAt = saoPauloDateRange(filters.createdFrom, filters.createdTo);
  }
  if (filters.q) {
    const digits = filters.q.replace(/\D/g, "");
    where.OR = [
      { processNumber: { contains: digits || filters.q } },
      { opposingParty: { contains: filters.q, mode: "insensitive" } },
      { client: { name: { contains: filters.q, mode: "insensitive" } } },
    ];
  }

  const rows = await prisma.process.findMany({
    where,
    select: { id: true },
    orderBy: { id: "asc" },
    take: EXPORT_ROW_CAP,
  });
  return rows.map((r) => r.id);
}

export async function findAgreementIdsForExport(
  filters: ExportFilters,
  tenantId: string,
  /** A5.1A: escopo de quem exporta (sempre por AND, inclusive nos ids). */
  scopeWhere?: Prisma.AgreementWhereInput,
): Promise<number[]> {
  const scoped = scopeWhere ? { AND: [scopeWhere] } : {};
  if (filters.ids?.length) {
    const rows = await prisma.agreement.findMany({
      where: { id: { in: filters.ids }, tenantId, ...scoped },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  const where: Prisma.AgreementWhereInput = { tenantId, ...scoped };
  if (filters.type === "receita" || filters.type === "despesa")
    where.type = filters.type;
  if (filters.clientId) where.clientId = filters.clientId;
  if (filters.responsibleId) where.responsibleId = filters.responsibleId;
  if (filters.createdFrom || filters.createdTo) {
    where.createdAt = saoPauloDateRange(filters.createdFrom, filters.createdTo);
  }
  if (filters.q) {
    where.OR = [
      { agreementNumber: { contains: filters.q, mode: "insensitive" } },
      { client: { name: { contains: filters.q, mode: "insensitive" } } },
    ];
  }

  const rows = await prisma.agreement.findMany({
    where,
    select: { id: true },
    orderBy: { id: "asc" },
    take: EXPORT_ROW_CAP,
  });
  return rows.map((r) => r.id);
}
