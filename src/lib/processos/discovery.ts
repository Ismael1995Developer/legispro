/**
 * Etapa 3B (A4) — "Processos identificados".
 *
 * Descobre, nas comunicações que o escritório JÁ recebeu do Monitoramento
 * jurídico (`CourtPublication` do próprio `tenantId`), números CNJ que ainda
 * não têm processo cadastrado, e guarda uma sugestão por escritório e CNJ
 * (`ProcessDiscovery`).
 *
 * - Só lê o banco do próprio escritório: nenhuma chamada a fornecedor,
 *   nenhuma sincronização, nenhum retroativo, nenhuma leitura de
 *   `SijInboxItem`.
 * - Nunca cadastra processo nem cria prazo: cadastrar é sempre pelo
 *   formulário (A3), com uma pessoa confirmando.
 * - Idempotente: `INSERT … ON CONFLICT` na chave (escritório, CNJ). Repetir
 *   não duplica e, com os dados iguais, não muda nada. O status nunca é
 *   mexido pela descoberta: IGNORADO continua ignorado.
 * - Lotes limitados: a atualização trata só os CNJs do lote gravado; a
 *   varredura completa anda `limit` CNJs por vez.
 * - Sigilo: comunicação sigilosa conta, marca `hasSigilosa`, mas não
 *   fornece tribunal nem classe.
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { DbClient } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import { formatCnj, isValidCnj } from "./cnj";
import { tribunalFromCnj } from "@/lib/publicacoes/prefill";

export const DISCOVERY_STATUSES = [
  "PENDENTE",
  "CADASTRADO",
  "IGNORADO",
] as const;
export type DiscoveryStatus = (typeof DISCOVERY_STATUSES)[number];

/** CNJs por varredura (a lista chama a cada abertura). */
export const DISCOVERY_SCAN_LIMIT = 200;

export class DiscoveryError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
    this.name = "DiscoveryError";
  }
}

interface Aggregate {
  processNumber: string;
  n: number;
  sig: boolean;
  unlinked: boolean;
  last: Date | null;
  provider: string;
  tribunal: string | null;
  classe: string | null;
  /** A5.1B: distribuição consolidada das comunicações. */
  rev: boolean;
  ndept: number;
  dept: number | null;
  nresp: number;
  resp: number | null;
}

/** Dígito verificador em SQL (mesma regra de `isValidCnj`), para a
 * varredura não reler para sempre um número inválido. */
const SQL_VALID_CNJ = Prisma.sql`(substr(cp."processNumber", 1, 7) || substr(cp."processNumber", 10, 11) || substr(cp."processNumber", 8, 2))::numeric % 97 = 1`;

/**
 * Atualiza as sugestões dos CNJs informados (ex.: os do lote que acabou de
 * chegar). Cria sugestão só para CNJ válido, sem processo no escritório e
 * com ao menos uma comunicação sem processo. Devolve quantas linhas foram
 * escritas.
 */
export async function refreshDiscoveries(
  tenantId: string,
  numbers: readonly (string | null | undefined)[],
  db: DbClient = prisma,
  now: Date = new Date(),
): Promise<number> {
  return (await refreshDiscoveriesDetailed(tenantId, numbers, db, now)).written;
}

/** Sugestão que ESTA chamada criou (Etapa 3C/A5 avisa só por estas). */
export interface CreatedDiscovery {
  id: number;
  processNumber: string;
  status: string;
  hasSigilosa: boolean;
  tribunal: string | null;
  lastAvailableAt: Date | null;
  /** A5.1B: distribuição (quem pode ver e ser avisado). */
  routing: string | null;
  departmentId: number | null;
  responsibleUserId: number | null;
  processId: number | null;
}

/**
 * Igual a `refreshDiscoveries`, mas devolve também as sugestões que esta
 * chamada INSERIU (`xmax = 0` no `RETURNING`). Com duas execuções
 * concorrentes, só a que inseriu a linha a recebe: o aviso sai uma vez.
 */
export async function refreshDiscoveriesDetailed(
  tenantId: string,
  numbers: readonly (string | null | undefined)[],
  db: DbClient = prisma,
  now: Date = new Date(),
): Promise<{ written: number; created: CreatedDiscovery[] }> {
  const valid = [
    ...new Set(numbers.filter((n): n is string => !!n && isValidCnj(n))),
  ];
  if (!valid.length) return { written: 0, created: [] };

  const aggregates = await db.$queryRaw<Aggregate[]>`
    SELECT cp."processNumber" AS "processNumber",
      count(*)::int AS n,
      bool_or(cp."category" = 'SIGILOSO') AS sig,
      bool_or(cp."processId" IS NULL) AS unlinked,
      max(cp."availableAt") AS last,
      max(cp."provider") AS provider,
      (array_agg(upper(btrim(cp."tribunal")) ORDER BY cp."availableAt" DESC, cp."id" DESC)
        FILTER (WHERE cp."category" <> 'SIGILOSO' AND btrim(coalesce(cp."tribunal", '')) <> ''))[1] AS tribunal,
      (array_agg(left(btrim(cp."classe"), 180) ORDER BY cp."availableAt" DESC, cp."id" DESC)
        FILTER (WHERE cp."category" <> 'SIGILOSO' AND btrim(coalesce(cp."classe", '')) <> ''))[1] AS classe,
      coalesce(bool_or(cp."routing" = 'REVISAO'), false) AS rev,
      count(DISTINCT cp."departmentId") FILTER (WHERE cp."routing" = 'OAB')::int AS ndept,
      min(cp."departmentId") FILTER (WHERE cp."routing" = 'OAB') AS dept,
      count(DISTINCT cp."responsibleUserId")
        FILTER (WHERE cp."routing" = 'OAB' AND cp."responsibleUserId" IS NOT NULL)::int AS nresp,
      min(cp."responsibleUserId") FILTER (WHERE cp."routing" = 'OAB') AS resp
    FROM "CourtPublication" cp
    WHERE cp."tenantId" = ${tenantId}
      AND cp."processNumber" IN (${Prisma.join(valid)})
    GROUP BY cp."processNumber"`;
  if (!aggregates.length) return { written: 0, created: [] };

  const [processes, existing] = await Promise.all([
    db.process.findMany({
      where: { tenantId, processNumber: { in: valid } },
      select: { processNumber: true },
    }),
    db.processDiscovery.findMany({
      where: { tenantId, processNumber: { in: valid } },
      select: { processNumber: true },
    }),
  ]);
  const registered = new Set(processes.map((p) => p.processNumber));
  const known = new Set(existing.map((d) => d.processNumber));

  // Sugestão nova só quando falta processo e há comunicação sem vínculo;
  // a sugestão que já existe sempre tem a contagem atualizada.
  const rows = aggregates.filter(
    (a) =>
      known.has(a.processNumber) ||
      (!registered.has(a.processNumber) && a.unlinked),
  );
  let created: CreatedDiscovery[] = [];
  if (rows.length) {
    // A5.1B: mesmo departamento em todas as comunicações → OAB; departamentos
    // diferentes (ou alguma em revisão) → REVISAO, sem departamento.
    const values = rows.map((r) => {
      const routing =
        r.rev || r.ndept > 1 ? "REVISAO" : r.ndept === 1 ? "OAB" : null;
      const dept = routing === "OAB" ? r.dept : null;
      const resp = routing === "OAB" && r.nresp === 1 ? r.resp : null;
      return Prisma.sql`(${tenantId}, ${r.processNumber}, ${r.provider}, ${r.n}::int, ${r.tribunal}::text, ${r.classe}::text, ${r.sig}::boolean, ${r.last}::timestamp, ${now}::timestamp, ${now}::timestamp, ${now}::timestamp, ${now}::timestamp, ${routing}::text, ${dept}::int, ${resp}::int)`;
    });
    const returned = await db.$queryRaw<
      Array<CreatedDiscovery & { inserted: boolean }>
    >`
      INSERT INTO "ProcessDiscovery" AS d ("tenantId", "processNumber", "provider",
        "communications", "tribunal", "classe", "hasSigilosa", "lastAvailableAt",
        "firstSeenAt", "lastSeenAt", "createdAt", "updatedAt",
        "routing", "departmentId", "responsibleUserId")
      VALUES ${Prisma.join(values)}
      ON CONFLICT ("tenantId", "processNumber") DO UPDATE SET
        "routing" = CASE WHEN d."routing" = 'MANUAL' THEN d."routing" ELSE EXCLUDED."routing" END,
        "departmentId" = CASE WHEN d."routing" = 'MANUAL' THEN d."departmentId" ELSE EXCLUDED."departmentId" END,
        "responsibleUserId" = CASE WHEN d."routing" = 'MANUAL' THEN d."responsibleUserId" ELSE EXCLUDED."responsibleUserId" END,
        "communications" = EXCLUDED."communications",
        "tribunal" = coalesce(EXCLUDED."tribunal", d."tribunal"),
        "classe" = coalesce(EXCLUDED."classe", d."classe"),
        "hasSigilosa" = EXCLUDED."hasSigilosa",
        "lastAvailableAt" = EXCLUDED."lastAvailableAt",
        "lastSeenAt" = CASE WHEN (d."communications", d."hasSigilosa", d."lastAvailableAt",
            d."tribunal", d."classe")
          IS DISTINCT FROM (EXCLUDED."communications", EXCLUDED."hasSigilosa",
            EXCLUDED."lastAvailableAt", coalesce(EXCLUDED."tribunal", d."tribunal"),
            coalesce(EXCLUDED."classe", d."classe"))
          THEN EXCLUDED."lastSeenAt" ELSE d."lastSeenAt" END,
        "updatedAt" = EXCLUDED."updatedAt"
      RETURNING d."id", d."processNumber", d."status", d."hasSigilosa",
        d."tribunal", d."lastAvailableAt", d."routing", d."departmentId",
        d."responsibleUserId", d."processId", (d.xmax = 0) AS inserted`;
    created = returned
      .filter((r) => r.inserted)
      .map(({ inserted: _inserted, ...rest }) => rest);
  }
  await reconcileDiscoveries(tenantId, db, valid);
  // A reconciliação pode ter marcado CADASTRADO (processo já existia): o
  // status devolvido é o de antes dela, então relê só as criadas.
  if (created.length) {
    const current = await db.processDiscovery.findMany({
      where: { tenantId, id: { in: created.map((c) => c.id) } },
      select: { id: true, status: true },
    });
    const status = new Map(current.map((r) => [r.id, r.status]));
    created = created.map((c) => ({
      ...c,
      status: status.get(c.id) ?? c.status,
    }));
  }
  return { written: rows.length, created };
}

/**
 * Acompanha o cadastro: sugestão cujo CNJ ganhou processo no escritório
 * vira CADASTRADO; CADASTRADO cujo processo foi excluído volta a PENDENTE.
 */
export async function reconcileDiscoveries(
  tenantId: string,
  db: DbClient = prisma,
  numbers?: readonly string[],
): Promise<void> {
  const only = numbers?.length
    ? Prisma.sql`AND d."processNumber" IN (${Prisma.join([...numbers])})`
    : Prisma.empty;
  await db.$executeRaw`
    UPDATE "ProcessDiscovery" d SET "status" = 'PENDENTE', "updatedAt" = now()
    WHERE d."tenantId" = ${tenantId} AND d."status" = 'CADASTRADO'
      AND d."processId" IS NULL ${only}`;
  await db.$executeRaw`
    UPDATE "ProcessDiscovery" d SET "status" = 'CADASTRADO', "processId" = p."id",
      "updatedAt" = now()
    FROM (
      SELECT DISTINCT ON ("processNumber") "id", "processNumber"
      FROM "Process"
      WHERE "tenantId" = ${tenantId} AND "processNumber" IS NOT NULL
      ORDER BY "processNumber", "id"
    ) p
    WHERE d."tenantId" = ${tenantId} AND d."processNumber" = p."processNumber"
      AND (d."status" <> 'CADASTRADO' OR d."processId" IS NULL) ${only}`;
}

/**
 * Varredura em lote: CNJs com comunicação sem processo que ainda não têm
 * sugestão nem processo. Cada chamada anda até `limit` CNJs; repetir
 * continua de onde parou, porque os já tratados deixam de ser candidatos.
 */
export async function discoverForTenant(
  tenantId: string,
  db: DbClient = prisma,
  limit = DISCOVERY_SCAN_LIMIT,
): Promise<{ scanned: number; written: number }> {
  const candidates = await db.$queryRaw<{ processNumber: string }[]>`
    SELECT cp."processNumber" AS "processNumber"
    FROM "CourtPublication" cp
    WHERE cp."tenantId" = ${tenantId}
      AND cp."processId" IS NULL
      AND cp."processNumber" IS NOT NULL
      AND ${SQL_VALID_CNJ}
      AND NOT EXISTS (SELECT 1 FROM "ProcessDiscovery" d
        WHERE d."tenantId" = ${tenantId} AND d."processNumber" = cp."processNumber")
      AND NOT EXISTS (SELECT 1 FROM "Process" p
        WHERE p."tenantId" = ${tenantId} AND p."processNumber" = cp."processNumber")
    GROUP BY cp."processNumber"
    ORDER BY min(cp."firstSeenAt"), cp."processNumber"
    LIMIT ${limit}`;
  const numbers = candidates.map((c) => c.processNumber);
  const written = numbers.length
    ? await refreshDiscoveries(tenantId, numbers, db)
    : 0;
  await reconcileDiscoveries(tenantId, db);
  return { scanned: numbers.length, written };
}

/* --------------------------------- leitura -------------------------------- */

export interface DiscoveryDTO {
  id: number;
  processNumber: string;
  processNumberMasked: string;
  status: DiscoveryStatus;
  tribunal: string | null;
  /** Tribunal tirado só do número (nenhuma comunicação aberta informou). */
  tribunalFromNumber: boolean;
  classe: string | null;
  communications: number;
  hasSigilosa: boolean;
  lastAvailableAt: string | null; // YYYY-MM-DD
  firstSeenAt: string;
  lastSeenAt: string;
  decidedAt: string | null;
  processId: number | null;
  /** A5.1B: distribuição (OAB, REVISAO, MANUAL ou nula) e destino. */
  routing: string | null;
  departmentId: number | null;
  departmentName: string | null;
}

export async function listDiscoveries(
  tenantId: string,
  input: { status?: DiscoveryStatus; page?: number; pageSize?: number } = {},
  db: DbClient = prisma,
  /** A5.1B: escopo de quem lista; vale para a lista e para as abas. */
  scopeWhere?: Prisma.ProcessDiscoveryWhereInput,
): Promise<{
  items: DiscoveryDTO[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<DiscoveryStatus, number>;
}> {
  const page = Math.max(1, input.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, input.pageSize ?? 30));
  const status = input.status ?? "PENDENTE";
  const scoped = scopeWhere ? { AND: [scopeWhere] } : {};
  const where = { tenantId, status, ...scoped };
  const [rows, total, grouped] = await Promise.all([
    db.processDiscovery.findMany({
      where,
      include: { department: { select: { name: true } } },
      orderBy: [{ lastSeenAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.processDiscovery.count({ where }),
    db.processDiscovery.groupBy({
      by: ["status"],
      where: { tenantId, ...scoped },
      _count: { _all: true },
    }),
  ]);
  const counts = { PENDENTE: 0, CADASTRADO: 0, IGNORADO: 0 };
  for (const g of grouped) {
    if (g.status in counts) counts[g.status as DiscoveryStatus] = g._count._all;
  }
  return {
    items: rows.map((row) => {
      const byNumber = row.tribunal ? null : tribunalFromCnj(row.processNumber);
      return {
        id: row.id,
        processNumber: row.processNumber,
        processNumberMasked: formatCnj(row.processNumber),
        status: row.status as DiscoveryStatus,
        tribunal: row.tribunal ?? byNumber,
        tribunalFromNumber: !row.tribunal && !!byNumber,
        classe: row.classe,
        communications: row.communications,
        hasSigilosa: row.hasSigilosa,
        lastAvailableAt:
          row.lastAvailableAt?.toISOString().slice(0, 10) ?? null,
        firstSeenAt: row.firstSeenAt.toISOString(),
        lastSeenAt: row.lastSeenAt.toISOString(),
        decidedAt: row.decidedAt?.toISOString() ?? null,
        processId: row.processId,
        routing: row.routing,
        departmentId: row.departmentId,
        departmentName: row.department?.name ?? null,
      };
    }),
    total,
    page,
    pageSize,
    counts,
  };
}

/** A5.1B: o necessário para o ponto único de escopo da sugestão. */
export function getDiscoveryScopeRecord(
  id: number,
  tenantId: string,
  db: DbClient = prisma,
) {
  return db.processDiscovery.findFirst({
    where: { id, tenantId },
    select: {
      processId: true,
      routing: true,
      departmentId: true,
      responsibleUserId: true,
      process: {
        select: {
          responsibleLawyerId: true,
          departmentId: true,
          departmentSource: true,
        },
      },
    },
  });
}

/**
 * A5.1B — revisão autorizada: uma pessoa decide o destino de uma sugestão
 * (por exemplo, OABs de departamentos diferentes). Vira MANUAL e a
 * ingestão nunca mais a reescreve. Quem chama confere a autorização.
 */
export async function routeDiscovery(
  id: number,
  tenantId: string,
  input: { departmentId: number; responsibleUserId: number | null },
  actorId: number,
  db: DbClient = prisma,
): Promise<void> {
  const current = await db.processDiscovery.findFirst({
    where: { id, tenantId },
    select: { routing: true, departmentId: true, responsibleUserId: true },
  });
  if (!current) throw new DiscoveryError("Sugestão não encontrada", 404);
  await db.processDiscovery.updateMany({
    where: { id, tenantId },
    data: { routing: "MANUAL", ...input },
  });
  await recordAudit(
    {
      actorId,
      tenantId,
      action: "PROCESS_DISCOVERY_ROUTE",
      entityType: "ProcessDiscovery",
      entityId: id,
      changes: { before: current, after: { routing: "MANUAL", ...input } },
    },
    db,
  );
}

/* --------------------------------- decisões ------------------------------- */

async function transition(
  id: number,
  tenantId: string,
  actorId: number,
  from: DiscoveryStatus,
  to: DiscoveryStatus,
  action: string,
  extra: Prisma.ProcessDiscoveryUncheckedUpdateManyInput = {},
  db: DbClient = prisma,
): Promise<{ processNumber: string }> {
  const current = await db.processDiscovery.findFirst({
    where: { id, tenantId },
    select: { processNumber: true },
  });
  if (!current) throw new DiscoveryError("Sugestão não encontrada", 404);
  // Troca condicional: duas pessoas decidindo juntas não passam as duas.
  const changed = await db.processDiscovery.updateMany({
    where: { id, tenantId, status: from },
    data: { status: to, decidedById: actorId, decidedAt: new Date(), ...extra },
  });
  if (changed.count === 0) {
    throw new DiscoveryError(
      "Esta sugestão já foi decidida. Atualize a lista.",
      409,
    );
  }
  await recordAudit(
    {
      actorId,
      tenantId,
      action,
      entityType: "ProcessDiscovery",
      entityId: id,
      changes: { from, to, ...extra } as Prisma.InputJsonValue,
    },
    db,
  );
  return current;
}

export function ignoreDiscovery(
  id: number,
  tenantId: string,
  actorId: number,
  db: DbClient = prisma,
) {
  return transition(
    id,
    tenantId,
    actorId,
    "PENDENTE",
    "IGNORADO",
    "PROCESS_DISCOVERY_IGNORE",
    {},
    db,
  );
}

export function restoreDiscovery(
  id: number,
  tenantId: string,
  actorId: number,
  db: DbClient = prisma,
) {
  return transition(
    id,
    tenantId,
    actorId,
    "IGNORADO",
    "PENDENTE",
    "PROCESS_DISCOVERY_RESTORE",
    {},
    db,
  );
}

/**
 * Vincula a sugestão a um processo já cadastrado (ex.: pré-processo sem CNJ
 * ou número antigo digitado diferente). Marca CADASTRADO e devolve o CNJ
 * para quem chamou vincular as comunicações. O processo não muda.
 */
export async function claimDiscoveryForProcess(
  id: number,
  tenantId: string,
  processId: number,
  actorId: number,
  db: DbClient = prisma,
): Promise<{ processNumber: string }> {
  const process = await db.process.findFirst({
    where: { id: processId, tenantId },
    select: { id: true },
  });
  if (!process) throw new DiscoveryError("Processo não encontrado", 404);
  return transition(
    id,
    tenantId,
    actorId,
    "PENDENTE",
    "CADASTRADO",
    "PROCESS_DISCOVERY_LINK",
    { processId },
    db,
  );
}

/** Desfaz a marcação se o vínculo das comunicações falhar. */
export async function releaseDiscoveryClaim(
  id: number,
  tenantId: string,
  db: DbClient = prisma,
): Promise<void> {
  await db.processDiscovery.updateMany({
    where: { id, tenantId, status: "CADASTRADO" },
    data: {
      status: "PENDENTE",
      processId: null,
      decidedById: null,
      decidedAt: null,
    },
  });
}
