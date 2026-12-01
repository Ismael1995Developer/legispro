/**
 * Repositório do módulo de Clientes — persistência no PostgreSQL (Prisma).
 * CRUD paginado + conversão idempotente de Agendamentos/Leads em Clientes.
 *
 * Fase 1.2 — isolamento de tenant: `tenantId` é parâmetro EXPLÍCITO em toda
 * função (nunca injeção automática/oculta — ver docs/legispro/
 * MULTITENANCY_SECURITY.md). `tenantId: string` nas rotas migradas
 * (src/app/api/painel/clientes/**); `tenantId: string | null` nas funções
 * também usadas por chamadores AINDA NÃO migrados (`src/lib/atendimentos/
 * wizard.ts`, `src/lib/dados/adapters/client-adapter.ts` — bulk import/
 * export, fora do escopo desta onda) — `null` preserva o comportamento
 * anterior (sem filtro de tenant) nesses dois pontos, registrado como
 * pendência explícita em docs/legispro/FASE_1_2_EXECUCAO.md, não uma lacuna
 * silenciosa.
 */

import { prisma } from "@/lib/prisma";
import { Prisma, type Client, type PrismaClient } from "@prisma/client";
import type { ClientDTO, ClientListFilters, ClientListResult } from "./types";
import type { ClientCreateInput, ClientUpdateInput } from "./validation";
import { bookingToClientInput, leadToClientInput } from "./mappers";
import { recordAudit } from "@/lib/audit";
import { saoPauloDateRange } from "@/lib/dashboard/date";
import { departmentDataForCreate } from "@/lib/organizacao/departamentos";

const PAGE_SIZE = 20;

type ClientDb = PrismaClient | Prisma.TransactionClient;

/** Erro de recurso inexistente — `handleApiError` o mapeia para HTTP 404. */
export class NotFoundError extends Error {
  status = 404;
  constructor(message = "Recurso não encontrado") {
    super(message);
  }
}

/** Serializa um Client do Prisma para o DTO da UI (datas em ISO). */
export function toClientDTO(c: Client): ClientDTO {
  return {
    ...c,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    lgpdConsentAt: c.lgpdConsentAt?.toISOString() ?? null,
    marketingConsentAt: c.marketingConsentAt?.toISOString() ?? null,
  };
}

/** Lista paginada de clientes + estatísticas globais por tipo/status. */
export async function listClients(
  filters: ClientListFilters,
  tenantId: string,
  scopeWhere?: Prisma.ClientWhereInput,
): Promise<ClientListResult> {
  const page = Math.max(1, filters.page ?? 1);

  // A5.1A: escopo sempre por AND (o OR da busca abaixo não o apaga).
  const where: Prisma.ClientWhereInput = {
    tenantId,
    ...(scopeWhere ? { AND: [scopeWhere] } : {}),
  };
  if (filters.departmentId) where.departmentId = filters.departmentId;
  if (filters.responsibleLawyerId) {
    where.responsibleLawyerId = filters.responsibleLawyerId;
  }
  if (filters.type) where.type = filters.type;
  if (typeof filters.isActive === "boolean") where.isActive = filters.isActive;
  if (filters.createdFrom || filters.createdTo) {
    where.createdAt = saoPauloDateRange(filters.createdFrom, filters.createdTo);
  }

  if (filters.q) {
    const q = filters.q.trim();
    const digits = q.replace(/\D/g, "");
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      ...(digits
        ? [
            { cpf: { contains: digits } },
            { cnpj: { contains: digits } },
            { phone: { contains: digits } },
            { cellphone: { contains: digits } },
          ]
        : []),
    ];
  }

  const [total, rows, pf, pj, inactive, withoutProcess] = await Promise.all([
    prisma.client.count({ where }),
    prisma.client.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        department: { select: { name: true } },
        responsibleLawyer: { select: { name: true } },
      },
    }),
    prisma.client.count({
      where: {
        tenantId,
        ...(scopeWhere ? { AND: [scopeWhere] } : {}),
        type: "PF",
      },
    }),
    prisma.client.count({
      where: {
        tenantId,
        ...(scopeWhere ? { AND: [scopeWhere] } : {}),
        type: "PJ",
      },
    }),
    prisma.client.count({
      where: {
        tenantId,
        ...(scopeWhere ? { AND: [scopeWhere] } : {}),
        isActive: false,
      },
    }),
    prisma.client.count({
      where: {
        tenantId,
        ...(scopeWhere ? { AND: [scopeWhere] } : {}),
        processes: { none: {} },
      },
    }),
  ]);

  return {
    total,
    page,
    pageSize: PAGE_SIZE,
    stats: { total: pf + pj, pf, pj, inactive, withoutProcess },
    clients: rows.map(({ department, responsibleLawyer, ...c }) => ({
      ...toClientDTO(c),
      departmentName: department?.name ?? null,
      responsibleLawyerName: responsibleLawyer?.name ?? null,
    })),
  };
}

export async function getClient(
  id: number,
  tenantId: string | null,
): Promise<ClientDTO | null> {
  const c = await prisma.client.findFirst({
    where: tenantId ? { id, tenantId } : { id },
  });
  return c ? toClientDTO(c) : null;
}

export async function createClient(
  input: ClientCreateInput,
  tenantId: string | null,
  userId?: number,
  db: ClientDb = prisma,
): Promise<ClientDTO> {
  // A5.1A: todo cliente novo nasce com departamento responsável.
  const { departmentId, ...data } = input as ClientCreateInput & {
    departmentId?: number | null;
  };
  const department = await departmentDataForCreate(
    db,
    tenantId,
    userId,
    departmentId,
  );
  const c = await db.client.create({
    data: { ...data, ...department, tenantId, createdById: userId ?? null },
  });
  return toClientDTO(c);
}

/**
 * `tenantId` aqui é só um GUARD (a mesma verificação de posse que já vale
 * pra `id`) — a rota chamadora já confirmou via `getClient(id, tenantId)`
 * que o registro pertence ao tenant antes de chegar aqui, então o `update`
 * em si continua por `id` (Prisma não tem unique composto [id, tenantId]
 * pra usar direto no `where` de update).
 */
export async function updateClient(
  id: number,
  tenantId: string | null,
  input: ClientUpdateInput | Prisma.ClientUncheckedUpdateInput,
  db: ClientDb = prisma,
): Promise<ClientDTO> {
  if (tenantId) {
    const owned = await db.client.findFirst({
      where: { id, tenantId },
      select: { id: true },
    });
    if (!owned) throw new NotFoundError("Cliente não encontrado");
  }
  const c = await db.client.update({ where: { id }, data: input });
  return toClientDTO(c);
}

export async function countClientDependents(
  id: number,
  tenantId: string | null,
  db: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<number> {
  const client = await db.client.findFirst({
    where: tenantId ? { id, tenantId } : { id },
    select: {
      _count: {
        select: {
          processes: true,
          financialEntries: true,
          agreements: true,
          legalActions: true,
          generatedDocuments: true,
          attendances: true,
          // BUG-006: contrato e caso (Restrict → erro de FK) e recebível
          // (Cascade → sumia sem aviso).
          contracts: true,
          caseReceipts: true,
          workflowInstances: true,
        },
      },
    },
  });
  if (!client) return 0;
  return Object.values(client._count).reduce(
    (total, count) => total + count,
    0,
  );
}

export async function deleteClient(
  id: number,
  tenantId: string | null,
  actorId?: number,
): Promise<void> {
  const client = await prisma.client.findFirst({
    where: tenantId ? { id, tenantId } : { id },
    select: { name: true },
  });
  if (!client) throw new NotFoundError("Cliente não encontrado");
  const conflict = () =>
    new ClientConflictError(
      "O cliente possui vínculos jurídicos ou financeiros. Inative o cadastro em vez de excluí-lo.",
    );
  // BUG-006: contagem e exclusão na mesma transação; FK inesperada → 409.
  await prisma
    .$transaction(async (tx) => {
      if ((await countClientDependents(id, tenantId, tx)) > 0) throw conflict();
      if (actorId) {
        await recordAudit(
          {
            actorId,
            action: "DELETE",
            entityType: "Client",
            entityId: id,
            changes: { name: client.name },
          },
          tx,
        );
      }
      await tx.client.delete({ where: { id } });
    })
    .catch((error: unknown) => {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2003"
      ) {
        throw conflict();
      }
      throw error;
    });
}

export class ClientConflictError extends Error {
  status = 409;
}

export interface ConversionResult {
  client: ClientDTO;
  /** false quando o cliente de origem já existia (operação idempotente). */
  created: boolean;
}

/** Cria (ou retorna) o Cliente de um Agendamento. Idempotente por bookingId. */
export async function createClientFromBooking(
  bookingId: number,
  tenantId: string | null,
  userId?: number,
): Promise<ConversionResult> {
  const existing = await prisma.client.findFirst({
    where: tenantId
      ? { convertedFromBookingId: bookingId, tenantId }
      : { convertedFromBookingId: bookingId },
  });
  if (existing) return { client: toClientDTO(existing), created: false };

  // Fase 1.2O: Booking também é TENANT DIRETO — nunca converter um
  // agendamento de outro tenant num cliente deste tenant.
  const booking = await prisma.booking.findFirst({
    where: tenantId ? { id: bookingId, tenantId } : { id: bookingId },
  });
  if (!booking) throw new NotFoundError("Agendamento não encontrado");

  const department = await departmentDataForCreate(prisma, tenantId, userId);
  const c = await prisma.client.create({
    data: {
      ...department,
      ...bookingToClientInput(booking),
      tenantId,
      createdById: userId ?? null,
    },
  });
  return { client: toClientDTO(c), created: true };
}

/** Namespace do lock de conversão de lead (BUG-007). Fixo: mudar exige
 * revisar outros `pg_advisory_xact_lock` de dois argumentos. */
const LEAD_CONVERSION_LOCK = 70070;

/** Cria (ou retorna) o Cliente de um Lead do CRM. Idempotente por leadId.
 *
 * BUG-007: antes era busca-e-cria sem serialização — conversões simultâneas
 * do mesmo lead (duplo clique, duas abas) criavam um cliente cada. Agora a
 * conversão roda numa transação com `pg_advisory_xact_lock` por lead: a
 * segunda espera a primeira terminar e encontra o cliente já criado. Sem
 * migration (o UNIQUE em `convertedFromLeadId` fica para depois de checar
 * duplicatas antigas em produção — ver docs/reliability/BUGS.md). */
export async function createClientFromLead(
  leadId: number,
  tenantId: string | null,
  userId?: number,
): Promise<ConversionResult> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LEAD_CONVERSION_LOCK}::int, ${leadId}::int)`;

    const existing = await tx.client.findFirst({
      where: tenantId
        ? { convertedFromLeadId: leadId, tenantId }
        : { convertedFromLeadId: leadId },
    });
    if (existing) return { client: toClientDTO(existing), created: false };

    // Fase 1.2O: mesma checagem cross-tenant que Booking, acima.
    const lead = await tx.lead.findFirst({
      where: tenantId ? { id: leadId, tenantId } : { id: leadId },
    });
    if (!lead) throw new NotFoundError("Lead não encontrado");

    const department = await departmentDataForCreate(tx, tenantId, userId);
    const c = await tx.client.create({
      data: {
        ...department,
        ...leadToClientInput(lead),
        tenantId,
        createdById: userId ?? null,
      },
    });
    return { client: toClientDTO(c), created: true };
  });
}
