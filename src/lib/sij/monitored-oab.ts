/**
 * Bloco A2 — OAB monitorada (docs/monitoramento-juridico/BUSINESS-RULES.md).
 *
 * Uma linha por escritório × inscrição. É a fonte do filtro da ingestão central
 * do SIJ (A1): a publicação só é distribuída a quem tem a OAB com `sijStatus`
 * ACTIVE na mesma conta do fornecedor.
 *
 * Ciclo do SIJ (nunca automático para ACTIVE):
 *   NONE → REQUESTED   (escritório pede; exige o módulo SIJ no plano)
 *        → REGISTERED  (plataforma cadastrou na conta SIJ; aguarda o fornecedor)
 *        → ACTIVE      (plataforma CONFIRMA que o fornecedor ativou)
 *        → SUSPENDED   (plataforma suspende; volta por novo pedido)
 *
 * Mesma OAB ACTIVE em mais de um escritório: só com aprovação explícita de
 * compartilhamento (`allowShared`), que vale para todas as linhas daquela OAB.
 * Sem ela a ativação é recusada; e, se existir sem aprovação (dado antigo), a
 * ingestão marca CONFLICT e não entrega a ninguém.
 */
import { HUMAN_ONLY } from "@/lib/permissions/agent-policy";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { DbClient } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import { assertActiveMembers } from "@/lib/tenant/assert-in-tenant";
import {
  djenOabLimit,
  isResourceEnabled,
  parseEntitlements,
} from "@/lib/modules/entitlements";
import { SIJ_RESOURCE } from "@/lib/modules/catalog";
import {
  DJEN_KEYS,
  normalizeDjenOab,
  parseDjenOabList,
} from "@/lib/djen/client";
import { normalizeOab, parseOabText, type NormalizedOab } from "./oab";
import { notifyMonitoringActivated } from "@/lib/notificacoes/juridicas";

export const SIJ_OAB_STATUSES = [
  "NONE",
  "REQUESTED",
  "REGISTERED",
  "ACTIVE",
  "SUSPENDED",
] as const;
export type SijOabStatus = (typeof SIJ_OAB_STATUSES)[number];
export type OabSource = "USER" | "LAWYER" | "DJEN" | "MANUAL";

/** Conta padrão do SIJ (token da plataforma). Conta por escritório, quando o
 * fornecedor oferecer, usa `tenant:<id>` (ROADMAP C4). */
export function platformSijAccountKey(): string {
  const key = (process.env.SIJ_ACCOUNT_KEY ?? "").trim();
  return /^[a-z0-9:_-]{1,64}$/i.test(key) ? key : "platform";
}

export class MonitoredOabError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
  ) {
    super(message);
    this.name = "MonitoredOabError";
  }
  get payload() {
    return { code: this.code };
  }
}

export function oabKey(row: { uf: string; number: string }): NormalizedOab {
  return `${row.uf}:${row.number}`;
}

function splitKey(key: NormalizedOab): { uf: string; number: string } {
  const [uf, number] = key.split(":");
  return { uf: uf!, number: number! };
}

/* ------------------------------- escritório ------------------------------- */

export interface MonitoredOabDTO {
  id: number;
  uf: string;
  number: string;
  label: string | null;
  source: string;
  userId: number | null;
  djenEnabled: boolean;
  sijStatus: SijOabStatus;
  sijRequestedAt: Date | null;
  sijActivatedAt: Date | null;
  /** A5.1B: distribuição desta OAB. */
  departmentId: number | null;
  defaultResponsibleId: number | null;
  usePrimaryFallback: boolean;
}

const TENANT_SELECT = {
  id: true,
  uf: true,
  number: true,
  label: true,
  source: true,
  userId: true,
  djenEnabled: true,
  sijStatus: true,
  sijRequestedAt: true,
  sijActivatedAt: true,
  departmentId: true,
  defaultResponsibleId: true,
  usePrimaryFallback: true,
} as const;

export async function listMonitoredOabs(
  tenantId: string,
  db: DbClient = prisma,
): Promise<MonitoredOabDTO[]> {
  const rows = await db.monitoredOab.findMany({
    where: { tenantId },
    orderBy: [{ uf: "asc" }, { number: "asc" }],
    select: TENANT_SELECT,
  });
  return rows as MonitoredOabDTO[];
}

/** Cadastra a OAB no LegisPro (só registro; não pede SIJ nem liga o DJEN). */
export async function addMonitoredOab(
  input: {
    tenantId: string;
    uf: string;
    number: string;
    label?: string | null;
    userId?: number | null;
    actorId: number;
  },
  db: DbClient = prisma,
): Promise<MonitoredOabDTO> {
  const key = normalizeOab(input.uf, input.number);
  if (!key) {
    throw new MonitoredOabError(
      "OAB inválida: informe a UF (2 letras) e o número (até 7 dígitos).",
      400,
      "INVALID_OAB",
    );
  }
  await assertActiveMembers(
    db,
    input.tenantId,
    [input.userId],
    "O advogado selecionado não pertence a este escritório",
  );
  const { uf, number } = splitKey(key);
  try {
    const row = await db.monitoredOab.create({
      data: {
        tenantId: input.tenantId,
        uf,
        number,
        label: input.label?.trim().slice(0, 120) || null,
        userId: input.userId ?? null,
        source: input.userId ? "USER" : "MANUAL",
      },
      select: TENANT_SELECT,
    });
    await recordAudit(
      {
        actorId: input.actorId,
        tenantId: input.tenantId,
        action: "MONITORED_OAB_CREATE",
        entityType: "MonitoredOab",
        entityId: row.id,
        changes: { oab: key },
      },
      db,
    );
    return row as MonitoredOabDTO;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new MonitoredOabError(
        "Esta OAB já está cadastrada neste escritório.",
        409,
        "DUPLICATE_OAB",
      );
    }
    throw error;
  }
}

async function tenantHasSij(db: DbClient, tenantId: string): Promise<boolean> {
  const tenant = await db.tenant.findUnique({
    where: { id: tenantId },
    select: { entitlements: true },
  });
  if (!tenant) return false;
  const modules = parseEntitlements(tenant.entitlements);
  return (
    isResourceEnabled(modules, "processes") &&
    isResourceEnabled(modules, SIJ_RESOURCE)
  );
}

/** Escritório pede o monitoramento no SIJ. Só com o módulo no plano (Basic com
 * o adicional, Plus/Premium). Idempotente: pedido já feito volta como está. */
export async function requestSijMonitoring(
  input: { tenantId: string; id: number; actorId: number },
  db: DbClient = prisma,
): Promise<MonitoredOabDTO> {
  const row = await db.monitoredOab.findFirst({
    where: { id: input.id, tenantId: input.tenantId },
    select: TENANT_SELECT,
  });
  if (!row)
    throw new MonitoredOabError("OAB não encontrada.", 404, "NOT_FOUND");
  if (!(await tenantHasSij(db, input.tenantId))) {
    throw new MonitoredOabError(
      "O monitoramento jurídico não está incluído no plano deste escritório.",
      403,
      "SIJ_NOT_IN_PLAN",
    );
  }
  if (row.sijStatus !== "NONE" && row.sijStatus !== "SUSPENDED") {
    return row as MonitoredOabDTO;
  }
  const now = new Date();
  // Transição condicional: dois cliques simultâneos geram um pedido só.
  await db.monitoredOab.updateMany({
    where: {
      id: row.id,
      tenantId: input.tenantId,
      sijStatus: { in: ["NONE", "SUSPENDED"] },
    },
    data: {
      sijStatus: "REQUESTED",
      sijRequestedAt: now,
      sijRequestedById: input.actorId,
    },
  });
  await recordAudit(
    {
      actorId: input.actorId,
      tenantId: input.tenantId,
      action: "SIJ_OAB_REQUEST",
      entityType: "MonitoredOab",
      entityId: row.id,
      changes: { from: row.sijStatus, to: "REQUESTED" },
    },
    db,
  );
  return (await db.monitoredOab.findFirstOrThrow({
    where: { id: row.id, tenantId: input.tenantId },
    select: TENANT_SELECT,
  })) as MonitoredOabDTO;
}

/* ---------------------------------- DJEN ---------------------------------- */

type Tx = Prisma.TransactionClient;

/** Serializa as mudanças de OAB do DJEN de um escritório (limite do plano). */
async function lockDjen(tx: Tx, tenantId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"legispro:quota:djenOabs"}), hashtext(${tenantId}))`;
}

/** Espelho em `Setting.djen_oabs` (ordem de cadastro): mantém a imagem
 * anterior funcionando num rollback. A fonte é `MonitoredOab`. */
async function mirrorDjenSetting(tx: Tx, tenantId: string): Promise<void> {
  const rows = await tx.monitoredOab.findMany({
    where: { tenantId, djenEnabled: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { uf: true, number: true },
  });
  if (rows.length) {
    const value = JSON.stringify(
      rows.map((row) => ({ numero: row.number, uf: row.uf })),
    );
    await tx.setting.upsert({
      where: { tenantId_key: { tenantId, key: DJEN_KEYS.lista } },
      create: { tenantId, key: DJEN_KEYS.lista, value },
      update: { value },
    });
  } else {
    await tx.setting.deleteMany({ where: { tenantId, key: DJEN_KEYS.lista } });
  }
  // A OAB única antiga (Feature-042) não vale mais.
  await tx.setting.deleteMany({
    where: { tenantId, key: { in: [DJEN_KEYS.numero, DJEN_KEYS.uf] } },
  });
}

async function djenLimitOf(tx: Tx, tenantId: string): Promise<number> {
  const tenant = await tx.tenant.findUnique({
    where: { id: tenantId },
    select: { entitlements: true },
  });
  return djenOabLimit(tenant?.entitlements ?? null);
}

function djenLimitError(limit: number): MonitoredOabError {
  const error = new MonitoredOabError(
    `Seu plano permite ${limit} OAB${limit > 1 ? "s" : ""} nas publicações judiciais. Contrate OAB adicional para cadastrar mais.`,
    409,
    "OAB_LIMIT",
  );
  Object.defineProperty(error, "payload", {
    value: { code: "OAB_LIMIT", limit },
  });
  return error;
}

/** Liga/desliga o DJEN para uma OAB do escritório. Ligar respeita o limite do
 * plano (`limits.djenOabs`) dentro da trava: dois cliques simultâneos não
 * furam o limite. */
export async function setDjenEnabled(
  input: { tenantId: string; id: number; enabled: boolean; actorId: number },
  db: typeof prisma = prisma,
): Promise<MonitoredOabDTO> {
  return db.$transaction(async (tx) => {
    await lockDjen(tx, input.tenantId);
    const row = await tx.monitoredOab.findFirst({
      where: { id: input.id, tenantId: input.tenantId },
      select: { id: true, djenEnabled: true, uf: true, number: true },
    });
    if (!row) {
      throw new MonitoredOabError("OAB não encontrada.", 404, "NOT_FOUND");
    }
    if (input.enabled && !row.djenEnabled) {
      const [used, limit] = await Promise.all([
        tx.monitoredOab.count({
          where: { tenantId: input.tenantId, djenEnabled: true },
        }),
        djenLimitOf(tx, input.tenantId),
      ]);
      if (used >= limit) throw djenLimitError(limit);
    }
    if (row.djenEnabled !== input.enabled) {
      await tx.monitoredOab.update({
        where: { id: row.id },
        data: { djenEnabled: input.enabled },
      });
      await mirrorDjenSetting(tx, input.tenantId);
      await recordAudit(
        {
          actorId: input.actorId,
          tenantId: input.tenantId,
          action: input.enabled ? "DJEN_OAB_ENABLE" : "DJEN_OAB_DISABLE",
          entityType: "MonitoredOab",
          entityId: row.id,
          changes: { oab: oabKey(row) },
        },
        tx,
      );
    }
    return (await tx.monitoredOab.findFirstOrThrow({
      where: { id: row.id, tenantId: input.tenantId },
      select: TENANT_SELECT,
    })) as MonitoredOabDTO;
  });
}

/** Remove a OAB do LegisPro. Com pedido ou monitoramento no SIJ em curso,
 * recusa: a OAB está (ou vai estar) na conta do fornecedor e a saída precisa
 * passar pela plataforma (suspensão) primeiro. */
export async function removeMonitoredOab(
  input: { tenantId: string; id: number; actorId: number },
  db: typeof prisma = prisma,
): Promise<void> {
  await db.$transaction(async (tx) => {
    await lockDjen(tx, input.tenantId);
    const row = await tx.monitoredOab.findFirst({
      where: { id: input.id, tenantId: input.tenantId },
      select: { id: true, sijStatus: true, uf: true, number: true },
    });
    if (!row) {
      throw new MonitoredOabError("OAB não encontrada.", 404, "NOT_FOUND");
    }
    if (["REQUESTED", "REGISTERED", "ACTIVE"].includes(row.sijStatus)) {
      throw new MonitoredOabError(
        "Esta OAB tem monitoramento jurídico pedido ou ativo. Peça a suspensão ao suporte antes de removê-la.",
        409,
        "SIJ_IN_USE",
      );
    }
    await tx.monitoredOab.delete({ where: { id: row.id } });
    await mirrorDjenSetting(tx, input.tenantId);
    await recordAudit(
      {
        actorId: input.actorId,
        tenantId: input.tenantId,
        action: "MONITORED_OAB_DELETE",
        entityType: "MonitoredOab",
        entityId: row.id,
        changes: { oab: oabKey(row) },
      },
      tx,
    );
  });
}

/** Rota antiga do DJEN (lista inteira): grava a seleção na OAB unificada.
 * OAB nova entra com origem DJEN; as que saem da lista só desligam o DJEN
 * (a linha fica, porque pode ter SIJ). O limite é conferido na trava. */
export async function replaceDjenSelection(
  input: {
    tenantId: string;
    oabs: Array<{ numero: string; uf: string }>;
    actorId: number;
  },
  db: typeof prisma = prisma,
): Promise<void> {
  await db.$transaction(async (tx) => {
    await lockDjen(tx, input.tenantId);
    const limit = await djenLimitOf(tx, input.tenantId);
    if (input.oabs.length > limit) throw djenLimitError(limit);
    const keys: Array<{ uf: string; number: string }> = [];
    for (const oab of input.oabs) {
      const key = normalizeOab(oab.uf, oab.numero);
      if (key) keys.push(splitKey(key));
    }
    for (const key of keys) {
      await tx.monitoredOab.upsert({
        where: {
          tenantId_uf_number: { tenantId: input.tenantId, ...key },
        },
        create: {
          tenantId: input.tenantId,
          ...key,
          source: "DJEN",
          djenEnabled: true,
        },
        update: { djenEnabled: true },
      });
    }
    await tx.monitoredOab.updateMany({
      where: {
        tenantId: input.tenantId,
        djenEnabled: true,
        NOT: keys.length ? { OR: keys } : undefined,
      },
      data: { djenEnabled: false },
    });
    await mirrorDjenSetting(tx, input.tenantId);
    await recordAudit(
      {
        actorId: input.actorId,
        tenantId: input.tenantId,
        action: "DJEN_OAB_REPLACE",
        entityType: "MonitoredOab",
        entityId: input.tenantId,
        changes: { oabs: keys.map(oabKey) },
      },
      tx,
    );
  });
}

/** Resumo do cartão de OABs do escritório: lista, uso do DJEN e se o plano
 * permite pedir o SIJ. Só números e as OABs do próprio escritório. */
export async function getTenantOabPanel(
  tenantId: string,
  db: typeof prisma = prisma,
): Promise<{
  oabs: MonitoredOabDTO[];
  djen: { limit: number; enabled: number };
  sijEntitled: boolean;
}> {
  const [oabs, tenant] = await Promise.all([
    db.monitoredOab.findMany({
      where: { tenantId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: TENANT_SELECT,
    }),
    db.tenant.findUnique({
      where: { id: tenantId },
      select: { entitlements: true },
    }),
  ]);
  const modules = parseEntitlements(tenant?.entitlements ?? null);
  return {
    oabs: oabs as MonitoredOabDTO[],
    djen: {
      limit: djenOabLimit(tenant?.entitlements ?? null),
      enabled: oabs.filter((o) => o.djenEnabled).length,
    },
    sijEntitled:
      isResourceEnabled(modules, "processes") &&
      isResourceEnabled(modules, SIJ_RESOURCE),
  };
}

/* ------------------------------- plataforma ------------------------------- */

export interface PlatformOabDTO {
  id: number;
  tenantSlug: string;
  uf: string;
  number: string;
  sijStatus: SijOabStatus;
  sijAccountKey: string | null;
  sijSharedApproved: boolean;
  sijRequestedAt: Date | null;
  sijRegisteredAt: Date | null;
  sijActivatedAt: Date | null;
  /** Outros escritórios com a mesma OAB pedida, cadastrada ou ativa. */
  otherTenants: number;
}

/** Fila da plataforma: OABs por status. Sem nome de advogado nem conteúdo. */
export async function listOabsForPlatform(
  status: SijOabStatus | undefined,
  db: DbClient = prisma,
): Promise<PlatformOabDTO[]> {
  const rows = await db.monitoredOab.findMany({
    where: status ? { sijStatus: status } : { sijStatus: { not: "NONE" } },
    orderBy: [{ sijRequestedAt: "asc" }, { id: "asc" }],
    take: 500,
    select: {
      id: true,
      uf: true,
      number: true,
      sijStatus: true,
      sijAccountKey: true,
      sijSharedApproved: true,
      sijRequestedAt: true,
      sijRegisteredAt: true,
      sijActivatedAt: true,
      tenantId: true,
      tenant: { select: { slug: true } },
    },
  });
  const keys = [...new Set(rows.map(oabKey))];
  const peers = keys.length
    ? await db.monitoredOab.findMany({
        where: {
          OR: keys.map((key) => splitKey(key)),
          sijStatus: { in: ["REQUESTED", "REGISTERED", "ACTIVE"] },
        },
        select: { uf: true, number: true, tenantId: true },
      })
    : [];
  return rows.map((row) => ({
    id: row.id,
    tenantSlug: row.tenant.slug,
    uf: row.uf,
    number: row.number,
    sijStatus: row.sijStatus as SijOabStatus,
    sijAccountKey: row.sijAccountKey,
    sijSharedApproved: row.sijSharedApproved,
    sijRequestedAt: row.sijRequestedAt,
    sijRegisteredAt: row.sijRegisteredAt,
    sijActivatedAt: row.sijActivatedAt,
    otherTenants: new Set(
      peers
        .filter((p) => oabKey(p) === oabKey(row) && p.tenantId !== row.tenantId)
        .map((p) => p.tenantId),
    ).size,
  }));
}

export type PlatformOabAction =
  | { action: "register"; actor: string; accountKey?: string }
  | {
      action: "activate";
      actor: string;
      accountKey?: string;
      /** Tem de ser `true`: a plataforma afirma que o fornecedor ativou. */
      confirmVendorActive: boolean;
      allowShared?: boolean;
    }
  | { action: "suspend"; actor: string };

/**
 * Ação da plataforma sobre uma OAB. Devolve o `tenantId` afetado e se ela ficou
 * ACTIVE (o chamador redistribui o que já está na área de preparação, sem
 * chamar o fornecedor).
 */
export async function applyPlatformOabAction(
  id: number,
  input: PlatformOabAction,
  db: typeof prisma = prisma,
): Promise<{ tenantId: string; status: SijOabStatus; activated: boolean }> {
  const actor = input.actor.trim().slice(0, 120);
  if (!actor) {
    throw new MonitoredOabError(
      "Informe quem executa a ação.",
      400,
      "NO_ACTOR",
    );
  }
  const result = await db.$transaction(async (tx) => {
    const row = await tx.monitoredOab.findUnique({
      where: { id },
      select: {
        id: true,
        tenantId: true,
        uf: true,
        number: true,
        sijStatus: true,
      },
    });
    if (!row) {
      throw new MonitoredOabError("OAB não encontrada.", 404, "NOT_FOUND");
    }
    // Serializa decisões sobre a MESMA OAB (dois escritórios ativando juntos).
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(70071, hashtext(${oabKey(row)}))`;
    const now = new Date();
    const from = row.sijStatus as SijOabStatus;
    let to: SijOabStatus;
    const data: Prisma.MonitoredOabUpdateInput = {};

    if (input.action === "register") {
      // NONE é aceito: na virada, a plataforma registra as OABs que JÁ estão
      // na conta do fornecedor (vindas do backfill). ACTIVE não volta para cá.
      if (from === "ACTIVE") {
        throw new MonitoredOabError(
          "Esta OAB já está ativa.",
          409,
          "ALREADY_ACTIVE",
        );
      }
      to = "REGISTERED";
      Object.assign(data, {
        sijStatus: to,
        sijRegisteredAt: now,
        sijAccountKey: input.accountKey ?? platformSijAccountKey(),
      });
    } else if (input.action === "activate") {
      if (input.confirmVendorActive !== true) {
        throw new MonitoredOabError(
          "Confirme que o fornecedor ativou o monitoramento desta OAB.",
          400,
          "CONFIRMATION_REQUIRED",
        );
      }
      // Ativar exige o passo anterior (pedido ou cadastro na conta).
      if (from !== "REQUESTED" && from !== "REGISTERED") {
        throw new MonitoredOabError(
          from === "ACTIVE"
            ? "Esta OAB já está ativa."
            : "Registre a OAB na conta do SIJ antes de ativar.",
          409,
          from === "ACTIVE" ? "ALREADY_ACTIVE" : "INVALID_TRANSITION",
        );
      }
      if (!(await tenantHasSij(tx, row.tenantId))) {
        throw new MonitoredOabError(
          "O escritório não tem o módulo SIJ no plano.",
          409,
          "TENANT_NOT_ENTITLED",
        );
      }
      // Conflito é na MESMA conta do fornecedor (a distribuição é por conta).
      const account = input.accountKey ?? platformSijAccountKey();
      const others = await tx.monitoredOab.findMany({
        where: {
          uf: row.uf,
          number: row.number,
          sijStatus: "ACTIVE",
          sijAccountKey: account,
          tenantId: { not: row.tenantId },
        },
        select: { id: true },
      });
      if (others.length > 0 && input.allowShared !== true) {
        throw new MonitoredOabError(
          "Esta OAB já está ativa em outro escritório. Ative só depois de validar a autorização e a regra comercial (allowShared).",
          409,
          "OAB_SHARED_REQUIRES_APPROVAL",
        );
      }
      if (others.length > 0) {
        await tx.monitoredOab.updateMany({
          where: { id: { in: others.map((o) => o.id) } },
          data: { sijSharedApproved: true },
        });
      }
      to = "ACTIVE";
      Object.assign(data, {
        sijStatus: to,
        sijActivatedAt: now,
        sijActivatedBy: actor,
        sijAccountKey: account,
        sijSharedApproved: others.length > 0,
      });
      if (from === "REQUESTED") data.sijRegisteredAt = now;
    } else {
      if (from === "NONE" || from === "SUSPENDED") {
        throw new MonitoredOabError(
          "Esta OAB não está em monitoramento.",
          409,
          "INVALID_TRANSITION",
        );
      }
      to = "SUSPENDED";
      Object.assign(data, { sijStatus: to, sijSuspendedAt: now });
    }

    await tx.monitoredOab.update({ where: { id: row.id }, data });
    await recordAudit(
      {
        actorId: null,
        tenantId: row.tenantId,
        action: `SIJ_OAB_${input.action.toUpperCase()}`,
        entityType: "MonitoredOab",
        entityId: row.id,
        changes: {
          from,
          to,
          by: actor,
          ...(input.action === "activate"
            ? { allowShared: input.allowShared === true }
            : {}),
        },
      },
      tx,
    );
    return {
      tenantId: row.tenantId,
      status: to,
      activated: to === "ACTIVE",
      oab: { id: row.id, uf: row.uf, number: row.number, at: now },
    };
  });
  // Etapa 3C (A5): aviso aos administradores DEPOIS do commit; nunca lança.
  if (result.activated) {
    await notifyMonitoringActivated(
      {
        tenantId: result.tenantId,
        oabId: result.oab.id,
        uf: result.oab.uf,
        number: result.oab.number,
        activatedAt: result.oab.at,
      },
      db,
    );
  }
  return {
    tenantId: result.tenantId,
    status: result.status,
    activated: result.activated,
  };
}

/* --------------------------- índice da ingestão --------------------------- */

export interface ActiveOabIndex {
  /** OAB → escritórios com ela ACTIVE nesta conta. */
  holders: Map<NormalizedOab, string[]>;
  /** OAB ativa em mais de um escritório sem aprovação de todos: não entrega. */
  conflicted: Set<NormalizedOab>;
}

export async function loadActiveOabIndex(
  db: DbClient,
  accountKey: string,
): Promise<ActiveOabIndex> {
  const rows = await db.monitoredOab.findMany({
    where: { sijStatus: "ACTIVE", sijAccountKey: accountKey },
    select: {
      tenantId: true,
      uf: true,
      number: true,
      sijSharedApproved: true,
    },
  });
  const holders = new Map<NormalizedOab, string[]>();
  const unapproved = new Map<NormalizedOab, boolean>();
  for (const row of rows) {
    const key = oabKey(row);
    holders.set(key, [...(holders.get(key) ?? []), row.tenantId]);
    if (!row.sijSharedApproved) unapproved.set(key, true);
  }
  const conflicted = new Set<NormalizedOab>();
  for (const [key, tenants] of holders) {
    if (new Set(tenants).size > 1 && unapproved.get(key)) conflicted.add(key);
  }
  return { holders, conflicted };
}

/* -------------------------------- backfill -------------------------------- */

/**
 * Copia as OABs que já existem (usuários ADMIN/LAWYER ativos, advogados
 * parceiros ativos e a lista do DJEN) para `MonitoredOab`. Idempotente: linha
 * existente não é tocada. Nunca marca SIJ (fica NONE): a ativação é manual.
 */
export async function backfillMonitoredOabs(
  db: DbClient,
  tenantId: string,
): Promise<{ created: number; candidates: number }> {
  const [users, lawyers, settings] = await Promise.all([
    db.user.findMany({
      where: {
        status: "ACTIVE",
        ...HUMAN_ONLY,
        // PR 1B: advogado ou administrador NESTE escritório (papel do vínculo).
        tenantMemberships: {
          some: {
            tenantId,
            active: true,
            rbacStatus: "ACTIVE",
            legacyRole: { in: ["ADMIN", "LAWYER"] },
          },
        },
      },
      select: { id: true, name: true, oabNumber: true, oabState: true },
    }),
    db.lawyer.findMany({
      where: { tenantId, active: true },
      select: { name: true, oab: true },
    }),
    db.setting.findMany({
      where: {
        tenantId,
        key: { in: [DJEN_KEYS.lista, DJEN_KEYS.numero, DJEN_KEYS.uf] },
      },
      select: { key: true, value: true },
    }),
  ]);
  const setting = new Map(settings.map((s) => [s.key, s.value]));
  const djen = parseDjenOabList(setting.get(DJEN_KEYS.lista));
  if (djen.length === 0 && setting.get(DJEN_KEYS.numero)) {
    // Mesmo legado de `getDjenOabs`, inclusive a UF padrão "RS".
    const legacy = normalizeDjenOab({
      numero: setting.get(DJEN_KEYS.numero),
      uf: setting.get(DJEN_KEYS.uf) || "RS",
    });
    if (legacy) djen.push(legacy);
  }
  const djenKeys = new Set(
    djen.map((o) => normalizeOab(o.uf, o.numero)).filter(Boolean),
  );

  const rows = new Map<
    NormalizedOab,
    {
      source: OabSource;
      userId: number | null;
      label: string | null;
    }
  >();
  for (const user of users) {
    const key = normalizeOab(user.oabState, user.oabNumber);
    if (key && !rows.has(key))
      rows.set(key, { source: "USER", userId: user.id, label: user.name });
  }
  for (const lawyer of lawyers) {
    const key = parseOabText(lawyer.oab);
    if (key && !rows.has(key))
      rows.set(key, { source: "LAWYER", userId: null, label: lawyer.name });
  }
  for (const key of djenKeys) {
    if (key && !rows.has(key))
      rows.set(key, { source: "DJEN", userId: null, label: null });
  }
  if (rows.size === 0) return { created: 0, candidates: 0 };
  const result = await db.monitoredOab.createMany({
    data: [...rows].map(([key, row]) => ({
      tenantId,
      ...splitKey(key),
      source: row.source,
      userId: row.userId,
      label: row.label?.slice(0, 120) ?? null,
      djenEnabled: djenKeys.has(key),
    })),
    skipDuplicates: true,
  });
  return { created: result.count, candidates: rows.size };
}
