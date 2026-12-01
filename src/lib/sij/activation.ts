/**
 * Fluxo comercial do SIJ (docs/monitoramento-juridico/ONBOARDING.md e
 * LEADFORGE-CONTRACT.md): pedido de ativação de uma OAB, chamado na LeadForge
 * e decisões da plataforma.
 *
 * - O escritório pede: precisa do SIJ no plano (Basic com o adicional,
 *   Plus/Premium) e de vaga em `limits.sijOabs`. Sem isso: 403/409 com a oferta
 *   de contratação. Nada é cobrado aqui.
 * - Um pedido aberto por OAB (índice parcial). Repetir o clique ou o pagamento
 *   devolve o mesmo pedido.
 * - O chamado vai pela ponte de suporte da LeadForge com a chave de
 *   idempotência do pedido. Falhou: fica PENDING e é reenviado com backoff
 *   (cron ou próxima abertura do painel). Nunca dois chamados.
 * - A OAB só fica ACTIVE pela confirmação administrativa (`confirm`), que
 *   reaproveita a transição do A2 (`applyPlatformOabAction`).
 * - O chamado leva escritório, OAB, prazo e referência. Nenhum dado de processo.
 */
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { notifyMonitoringFailure } from "@/lib/notificacoes/juridicas";
import {
  isResourceEnabled,
  parseEntitlements,
  sijPlanLimits,
} from "@/lib/modules/entitlements";
import { SIJ_RESOURCE } from "@/lib/modules/catalog";
import {
  postSijActivation,
  postSupportRequest,
  readIaBridgeConfig,
  type IaBridgeConfig,
} from "@/lib/ia/leadforge-client";
import { applyPlatformOabAction, MonitoredOabError } from "./monitored-oab";

type Db = typeof prisma;
type Tx = Prisma.TransactionClient;

export const ACTIVATION_SLA_HOURS = 24;
const TICKET_BACKOFF_MIN = [1, 5, 30, 120, 360];
const TICKET_LEASE_MS = 2 * 60_000;
export const UPGRADE_HREF = "/painel/configuracoes/upgrade-extras";

export class ActivationError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
    public extra: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ActivationError";
  }
  get payload() {
    return { code: this.code, ...this.extra };
  }
}

/* ------------------------------- visão ------------------------------------ */

export interface ActivationView {
  id: number;
  operation: string;
  monitoredOabId: number;
  status: string;
  ticketStatus: string;
  ticketId: string | null;
  slaDueAt: Date;
  createdAt: Date;
  activatedAt: Date | null;
  retro: {
    kind: string;
    months: number;
    status: string;
    summary: unknown;
  } | null;
}

const VIEW_SELECT = {
  id: true,
  operation: true,
  monitoredOabId: true,
  status: true,
  ticketStatus: true,
  ticketId: true,
  slaDueAt: true,
  createdAt: true,
  activatedAt: true,
  retro: { select: { kind: true, months: true, status: true, summary: true } },
} as const;

/** Pedidos do escritório (o mais recente por OAB primeiro). */
export async function listTenantActivations(
  tenantId: string,
  db: Db = prisma,
): Promise<ActivationView[]> {
  return db.sijActivationRequest.findMany({
    where: { tenantId },
    orderBy: { id: "desc" },
    take: 100,
    select: VIEW_SELECT,
  });
}

/* ----------------------------- regra comercial ---------------------------- */

const IN_USE = ["REQUESTED", "REGISTERED", "ACTIVE"];

async function lockTenantSij(tx: Tx, tenantId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"legispro:quota:sijOabs"}), hashtext(${tenantId}))`;
}

async function commercialState(tx: Tx, tenantId: string) {
  const tenant = await tx.tenant.findUnique({
    where: { id: tenantId },
    select: { entitlements: true, status: true, accessBlock: true },
  });
  if (!tenant)
    throw new ActivationError("Escritório não encontrado.", 404, "NOT_FOUND");
  const modules = parseEntitlements(tenant.entitlements);
  const entitled =
    tenant.status === "ACTIVE" &&
    tenant.accessBlock === null &&
    isResourceEnabled(modules, "processes") &&
    isResourceEnabled(modules, SIJ_RESOURCE);
  return { entitled, ...sijPlanLimits(tenant.entitlements) };
}

/**
 * O escritório pede a ativação do SIJ para uma OAB já cadastrada. Idempotente
 * por OAB. `retro`: pede também a busca dos últimos meses (a primeira OAB do
 * escritório é gratuita; as demais ficam aguardando pagamento).
 */
export async function requestSijActivation(
  input: {
    tenantId: string;
    monitoredOabId: number;
    actorId: number;
    retro?: boolean;
  },
  deps: { db?: Db; now?: Date; deliver?: boolean } = {},
): Promise<ActivationView> {
  const db = deps.db ?? prisma;
  const now = deps.now ?? new Date();
  const requestId = await db.$transaction(async (tx) => {
    await lockTenantSij(tx, input.tenantId);
    const oab = await tx.monitoredOab.findFirst({
      where: { id: input.monitoredOabId, tenantId: input.tenantId },
      select: { id: true, sijStatus: true },
    });
    if (!oab)
      throw new ActivationError("OAB não encontrada.", 404, "NOT_FOUND");
    const state = await commercialState(tx, input.tenantId);
    if (!state.entitled) {
      throw new ActivationError(
        "O monitoramento jurídico não está no seu plano. Contrate o módulo adicional para ativar.",
        403,
        "SIJ_NOT_IN_PLAN",
        { offer: UPGRADE_HREF },
      );
    }
    const open = await tx.sijActivationRequest.findFirst({
      where: { monitoredOabId: oab.id, status: "OPEN", operation: "ACTIVATE" },
      select: { id: true, retroRequested: true },
    });
    if (open) {
      if (input.retro && !open.retroRequested) {
        await attachRetro(tx, input.tenantId, open.id, state.retroMonths);
      }
      return open.id;
    }
    if (oab.sijStatus === "ACTIVE") {
      throw new ActivationError(
        "Esta OAB já está no monitoramento jurídico.",
        409,
        "ALREADY_ACTIVE",
      );
    }
    const used = await tx.monitoredOab.count({
      where: {
        tenantId: input.tenantId,
        sijStatus: { in: IN_USE },
        id: { not: oab.id },
      },
    });
    if (used >= state.oabs) {
      throw new ActivationError(
        `Seu plano inclui ${state.oabs} OAB${state.oabs === 1 ? "" : "s"} no monitoramento jurídico. Contrate uma OAB adicional para incluir esta.`,
        409,
        "SIJ_OAB_LIMIT",
        { limit: state.oabs, offer: UPGRADE_HREF },
      );
    }
    await tx.monitoredOab.updateMany({
      where: {
        id: oab.id,
        tenantId: input.tenantId,
        sijStatus: { in: ["NONE", "SUSPENDED"] },
      },
      data: {
        sijStatus: "REQUESTED",
        sijRequestedAt: now,
        sijRequestedById: input.actorId,
      },
    });
    const created = await tx.sijActivationRequest.create({
      data: {
        tenantId: input.tenantId,
        monitoredOabId: oab.id,
        idempotencyKey: `sij-activation:${randomUUID()}`,
        slaDueAt: new Date(now.getTime() + ACTIVATION_SLA_HOURS * 3_600_000),
        retroRequested: input.retro === true,
        requestedById: input.actorId,
        ticketNextAt: now,
      },
      select: { id: true },
    });
    if (input.retro) {
      await attachRetro(tx, input.tenantId, created.id, state.retroMonths);
    }
    await recordAudit(
      {
        actorId: input.actorId,
        tenantId: input.tenantId,
        action: "SIJ_ACTIVATION_REQUEST",
        entityType: "SijActivationRequest",
        entityId: created.id,
        changes: { monitoredOabId: oab.id, retro: input.retro === true },
      },
      tx,
    );
    return created.id;
  });
  if (deps.deliver !== false) {
    await deliverActivationTicket(requestId, { db, now }).catch((error) => {
      console.error("[sij-activation] chamado não enviado agora:", error);
    });
  }
  return db.sijActivationRequest.findUniqueOrThrow({
    where: { id: requestId },
    select: VIEW_SELECT,
  });
}

/** Retroativo do pedido: FREE se o escritório ainda não usou o gratuito. */
async function attachRetro(
  tx: Tx,
  tenantId: string,
  requestId: number,
  months: number,
): Promise<void> {
  const freeUsed = await tx.sijRetroUsage.count({
    where: { tenantId, kind: "FREE", status: { not: "CANCELLED" } },
  });
  await tx.sijActivationRequest.update({
    where: { id: requestId },
    data: { retroRequested: true },
  });
  await tx.sijRetroUsage.upsert({
    where: { activationRequestId: requestId },
    create: {
      tenantId,
      activationRequestId: requestId,
      kind: freeUsed === 0 ? "FREE" : "PAID",
      months,
      status: freeUsed === 0 ? "WAITING_ACTIVATION" : "AWAITING_PAYMENT",
    },
    update: {},
  });
}

/* --------------------------- chamado na LeadForge -------------------------- */

const dateBr = (d: Date) =>
  d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

const emailSchema = z.string().trim().email().max(200);

/**
 * Quem pediu, de fonte autenticada: o usuário da sessão que criou o pedido,
 * lido do banco. E-mail inválido ou ausente → `null` (nunca vazio, nunca
 * inventado). Pedido gerado pelo sistema (desativação) não tem solicitante.
 */
async function authenticatedRequester(
  db: Db,
  userId: number | null,
): Promise<{ name: string; email: string } | null> {
  if (!userId) return null;
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { name: true, email: true, status: true },
  });
  if (!user || user.status !== "ACTIVE") return null;
  const email = emailSchema.safeParse(user.email);
  if (!email.success) return null;
  return {
    name: (user.name || "Administrador do escritório").slice(0, 120),
    email: email.data,
  };
}

/** Reserva controlada pelo suporte: ligada por padrão, desligável por env. */
function supportFallbackEnabled(): boolean {
  return (process.env.LEADFORGE_SIJ_SUPPORT_FALLBACK ?? "1").trim() !== "0";
}

/**
 * Envia (ou reenvia) o chamado de UM pedido à LeadForge (Feature-063).
 *
 * 1. Canal estruturado `POST /api/platform/legispro/sij/v1/ativacoes`.
 * 2. Reserva pelo suporte SÓ se a LeadForge responder 404/501 (rota ainda não
 *    publicada) e houver solicitante autenticado com e-mail válido.
 * 3. O canal que deu certo fica gravado (`ticketChannel`) e nunca muda: um
 *    pedido gera um chamado só. Erro de rede/5xx no canal estruturado NÃO cai
 *    na reserva (a LeadForge pode ter gravado): repete o mesmo canal com a
 *    mesma chave de idempotência.
 * Lease curto evita dois envios ao mesmo tempo.
 */
export async function deliverActivationTicket(
  requestId: number,
  deps: {
    db?: Db;
    now?: Date;
    config?: IaBridgeConfig | null;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<"OPEN" | "PENDING" | "SKIPPED"> {
  const db = deps.db ?? prisma;
  const now = deps.now ?? new Date();
  const claimed = await db.sijActivationRequest.updateMany({
    where: {
      id: requestId,
      status: "OPEN",
      ticketStatus: "PENDING",
      ticketNextAt: { lte: now },
    },
    data: { ticketNextAt: new Date(now.getTime() + TICKET_LEASE_MS) },
  });
  if (claimed.count === 0) return "SKIPPED";

  const request = await db.sijActivationRequest.findUniqueOrThrow({
    where: { id: requestId },
    select: {
      id: true,
      operation: true,
      reason: true,
      idempotencyKey: true,
      slaDueAt: true,
      ticketAttempts: true,
      ticketChannel: true,
      requestedById: true,
      tenant: { select: { slug: true } },
      monitoredOab: {
        select: { uf: true, number: true, label: true, sijStatus: true },
      },
      retro: { select: { kind: true, months: true, status: true } },
    },
  });
  const config = deps.config === undefined ? readIaBridgeConfig() : deps.config;
  const attempts = request.ticketAttempts + 1;
  const fail = async (code: string) => {
    const minutes =
      TICKET_BACKOFF_MIN[Math.min(attempts - 1, TICKET_BACKOFF_MIN.length - 1)];
    await db.sijActivationRequest.update({
      where: { id: request.id },
      data: {
        ticketAttempts: attempts,
        ticketError: code.slice(0, 60),
        ticketNextAt: new Date(now.getTime() + minutes! * 60_000),
      },
    });
    return "PENDING" as const;
  };
  const opened = async (
    channel: "STRUCTURED" | "SUPPORT",
    ticketId: unknown,
  ) => {
    await db.sijActivationRequest.update({
      where: { id: request.id },
      data: {
        ticketStatus: "OPEN",
        ticketChannel: channel,
        ticketId: String(ticketId ?? "").slice(0, 120) || null,
        ticketError: null,
        ticketAttempts: attempts,
      },
    });
    return "OPEN" as const;
  };
  if (!config) return fail("BRIDGE_NOT_CONFIGURED");

  const requester = await authenticatedRequester(db, request.requestedById);
  const oab = request.monitoredOab;

  if (request.ticketChannel !== "SUPPORT") {
    const structured = await postSijActivation(
      config,
      request.tenant.slug,
      {
        version: 1,
        requestId: request.id,
        idempotencyKey: request.idempotencyKey,
        operation: request.operation as "ACTIVATE" | "DEACTIVATE",
        reason: request.reason,
        oab: { uf: oab.uf, number: oab.number, sijStatus: oab.sijStatus },
        professionalName: oab.label,
        retro: request.retro
          ? {
              kind: request.retro.kind,
              months: request.retro.months,
              status: request.retro.status,
            }
          : null,
        slaDueAt: request.slaDueAt.toISOString(),
        ...(requester ? { requester } : {}),
      },
      deps.fetchImpl,
    );
    if (structured.ok) return opened("STRUCTURED", structured.data.ticketId);
    const notDeployed =
      request.ticketChannel === null &&
      (structured.status === 404 || structured.status === 501);
    if (!notDeployed || !supportFallbackEnabled()) {
      return fail(structured.code || `HTTP_${structured.status}`);
    }
  }

  // Reserva pelo suporte: exige solicitante autenticado com e-mail válido.
  if (!requester) return fail("NO_REQUESTER_EMAIL");
  const label = `OAB ${oab.uf} ${oab.number}`;
  const isDeactivation = request.operation === "DEACTIVATE";
  const retro = request.retro
    ? `sim, ${request.retro.months} meses (${request.retro.kind === "FREE" ? "gratuito" : "adicional"})`
    : "não";
  const description = [
    isDeactivation
      ? "Pedido de DESATIVAÇÃO do monitoramento SIJ no fornecedor (evitar custo recorrente)."
      : "Pedido de ativação do monitoramento SIJ.",
    `Escritório: ${request.tenant.slug}`,
    `${label}${oab.label ? ` (${oab.label.slice(0, 80)})` : ""}`,
    ...(isDeactivation
      ? [`Motivo: ${request.reason ?? "não informado"}`]
      : [`Busca retroativa: ${retro}`]),
    `Prazo: até ${dateBr(request.slaDueAt)} (24 horas).`,
    `Referência: ${request.idempotencyKey} (pedido ${request.id}).`,
    `Confirmar no LegisPro: POST /api/platform/sij/v1/activation-requests/${request.id}/confirm`,
  ].join("\n");
  const support = await postSupportRequest(
    config,
    request.tenant.slug,
    {
      category: "PLAN",
      subject: `${isDeactivation ? "Desativação" : "Ativação"} do monitoramento SIJ: ${label}`,
      description,
      idempotencyKey: request.idempotencyKey,
      requester,
    },
    deps.fetchImpl,
  );
  if (!support.ok) return fail(support.code || `HTTP_${support.status}`);
  return opened("SUPPORT", support.data.request?.id);
}

/** Recuperação automática: reenvia os chamados pendentes cujo prazo chegou. */
export async function retryDueActivationTickets(
  deps: { db?: Db; now?: Date; limit?: number } = {},
): Promise<{ sent: number; pending: number }> {
  const db = deps.db ?? prisma;
  const now = deps.now ?? new Date();
  const due = await db.sijActivationRequest.findMany({
    where: {
      status: "OPEN",
      ticketStatus: "PENDING",
      ticketNextAt: { lte: now },
    },
    orderBy: { ticketNextAt: "asc" },
    take: deps.limit ?? 20,
    select: { id: true },
  });
  let sent = 0;
  let pending = 0;
  for (const { id } of due) {
    const outcome = await deliverActivationTicket(id, { db, now });
    if (outcome === "OPEN") sent++;
    else if (outcome === "PENDING") pending++;
  }
  return { sent, pending };
}

/** Reenvio só dos chamados pendentes de UM escritório (ao abrir o painel). */
export async function retryTenantTickets(
  tenantId: string,
  deps: { db?: Db; now?: Date } = {},
): Promise<void> {
  const db = deps.db ?? prisma;
  const now = deps.now ?? new Date();
  const due = await db.sijActivationRequest.findMany({
    where: {
      tenantId,
      status: "OPEN",
      ticketStatus: "PENDING",
      ticketNextAt: { lte: now },
    },
    take: 5,
    select: { id: true },
  });
  for (const { id } of due) await deliverActivationTicket(id, { db, now });
}

/** O que o escritório pode contratar/usar no SIJ (onboarding e painel). */
export async function getSijCommercialView(
  tenantId: string,
  db: Db = prisma,
): Promise<{
  entitled: boolean;
  oabLimit: number;
  oabsInUse: number;
  retroMonths: number;
  freeRetroAvailable: boolean;
  offer: string;
}> {
  return db.$transaction(async (tx) => {
    const state = await commercialState(tx, tenantId);
    const [inUse, freeUsed] = await Promise.all([
      tx.monitoredOab.count({ where: { tenantId, sijStatus: { in: IN_USE } } }),
      tx.sijRetroUsage.count({
        where: { tenantId, kind: "FREE", status: { not: "CANCELLED" } },
      }),
    ]);
    return {
      entitled: state.entitled,
      oabLimit: state.oabs,
      oabsInUse: inUse,
      retroMonths: state.retroMonths,
      freeRetroAvailable: freeUsed === 0,
      offer: UPGRADE_HREF,
    };
  });
}

/* ------------------------------ plataforma -------------------------------- */

async function loadRequest(db: Db, id: number) {
  const request = await db.sijActivationRequest.findUnique({
    where: { id },
    select: {
      id: true,
      tenantId: true,
      monitoredOabId: true,
      status: true,
      operation: true,
      retro: { select: { id: true, status: true, kind: true } },
    },
  });
  if (!request)
    throw new ActivationError("Pedido não encontrado.", 404, "NOT_FOUND");
  return request;
}

export interface PlatformActivationDTO {
  id: number;
  operation: string;
  reason: string | null;
  ticketChannel: string | null;
  updatedAt: Date;
  tenantSlug: string;
  oab: { uf: string; number: string; sijStatus: string };
  status: string;
  ticketStatus: string;
  ticketId: string | null;
  ticketError: string | null;
  slaDueAt: Date;
  overdue: boolean;
  createdAt: Date;
  activatedAt: Date | null;
  failureCode: string | null;
  retro: { kind: string; months: number; status: string } | null;
}

/** Fila da plataforma. Só escritório, OAB, estados e datas. */
export async function listActivationsForPlatform(
  filter: {
    status?: string;
    id?: number;
    operation?: string;
    /** Reconciliação: só o que mudou desde este instante. */
    updatedSince?: Date;
  },
  db: Db = prisma,
  now: Date = new Date(),
): Promise<PlatformActivationDTO[]> {
  const rows = await db.sijActivationRequest.findMany({
    where: {
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.id ? { id: filter.id } : {}),
      ...(filter.operation ? { operation: filter.operation } : {}),
      ...(filter.updatedSince
        ? { updatedAt: { gte: filter.updatedSince } }
        : {}),
    },
    orderBy: { id: "asc" },
    take: 500,
    select: {
      id: true,
      operation: true,
      reason: true,
      ticketChannel: true,
      updatedAt: true,
      status: true,
      ticketStatus: true,
      ticketId: true,
      ticketError: true,
      slaDueAt: true,
      createdAt: true,
      activatedAt: true,
      failureCode: true,
      tenant: { select: { slug: true } },
      monitoredOab: { select: { uf: true, number: true, sijStatus: true } },
      retro: { select: { kind: true, months: true, status: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    operation: row.operation,
    reason: row.reason,
    ticketChannel: row.ticketChannel,
    updatedAt: row.updatedAt,
    tenantSlug: row.tenant.slug,
    oab: row.monitoredOab,
    status: row.status,
    ticketStatus: row.ticketStatus,
    ticketId: row.ticketId,
    ticketError: row.ticketError,
    slaDueAt: row.slaDueAt,
    overdue: row.status === "OPEN" && row.slaDueAt < now,
    createdAt: row.createdAt,
    activatedAt: row.activatedAt,
    failureCode: row.failureCode,
    retro: row.retro,
  }));
}

/**
 * Confirmação administrativa: a OAB foi cadastrada e ativada no fornecedor.
 * Só aqui a OAB vira ACTIVE (transição do A2, com as mesmas travas). O
 * retroativo gratuito entra na fila. Repetir é seguro.
 */
export async function confirmActivation(
  id: number,
  input: { actor: string; accountKey?: string; allowShared?: boolean },
  db: Db = prisma,
  now: Date = new Date(),
): Promise<{ status: string; tenantId: string; activatedNow: boolean }> {
  const request = await loadRequest(db, id);
  if (request.operation === "DEACTIVATE") {
    return confirmDeactivation(request, input.actor, db, now);
  }
  if (request.status === "ACTIVATED") {
    return {
      status: "ACTIVATED",
      tenantId: request.tenantId,
      activatedNow: false,
    };
  }
  if (request.status !== "OPEN") {
    throw new ActivationError(
      "Este pedido não está aberto.",
      409,
      "INVALID_TRANSITION",
    );
  }
  try {
    await applyPlatformOabAction(
      request.monitoredOabId,
      {
        action: "activate",
        actor: input.actor,
        accountKey: input.accountKey,
        confirmVendorActive: true,
        allowShared: input.allowShared,
      },
      db,
    );
  } catch (error) {
    // OAB já ativa por outro caminho (rota A2): o pedido se fecha mesmo assim.
    if (
      !(error instanceof MonitoredOabError && error.code === "ALREADY_ACTIVE")
    ) {
      throw error;
    }
  }
  await db.$transaction(async (tx) => {
    await tx.sijActivationRequest.updateMany({
      where: { id, status: "OPEN" },
      data: { status: "ACTIVATED", activatedAt: now, closedAt: now },
    });
    await tx.sijRetroUsage.updateMany({
      where: { activationRequestId: id, status: "WAITING_ACTIVATION" },
      data: { status: "QUEUED" },
    });
    await recordAudit(
      {
        actorId: null,
        tenantId: request.tenantId,
        action: "SIJ_ACTIVATION_CONFIRM",
        entityType: "SijActivationRequest",
        entityId: id,
        changes: { by: input.actor.slice(0, 120) },
      },
      tx,
    );
  });
  return {
    status: "ACTIVATED",
    tenantId: request.tenantId,
    activatedNow: true,
  };
}

/**
 * A equipe cadastrou a OAB na conta do fornecedor (ainda não ativa). O
 * escritório passa a ver "cadastrada, aguardando ativação". Repetir é seguro.
 */
export async function registerActivation(
  id: number,
  input: { actor: string; accountKey?: string },
  db: Db = prisma,
): Promise<{ status: string; oabStatus: string }> {
  const request = await loadRequest(db, id);
  if (request.operation !== "ACTIVATE" || request.status !== "OPEN") {
    throw new ActivationError(
      "Só um pedido de ativação aberto pode ser marcado como cadastrado.",
      409,
      "INVALID_TRANSITION",
    );
  }
  const oab = await db.monitoredOab.findUniqueOrThrow({
    where: { id: request.monitoredOabId },
    select: { sijStatus: true },
  });
  if (oab.sijStatus !== "REGISTERED") {
    await applyPlatformOabAction(
      request.monitoredOabId,
      { action: "register", actor: input.actor, accountKey: input.accountKey },
      db,
    );
  }
  return { status: request.status, oabStatus: "REGISTERED" };
}

/** A equipe confirmou que a OAB saiu da conta do fornecedor. */
async function confirmDeactivation(
  request: Awaited<ReturnType<typeof loadRequest>>,
  actor: string,
  db: Db,
  now: Date,
): Promise<{ status: string; tenantId: string; activatedNow: boolean }> {
  if (request.status === "DONE") {
    return { status: "DONE", tenantId: request.tenantId, activatedNow: false };
  }
  if (request.status !== "OPEN") {
    throw new ActivationError(
      "Este pedido não está aberto.",
      409,
      "INVALID_TRANSITION",
    );
  }
  const oab = await db.monitoredOab.findUniqueOrThrow({
    where: { id: request.monitoredOabId },
    select: { sijStatus: true },
  });
  if (oab.sijStatus === "ACTIVE" || oab.sijStatus === "REGISTERED") {
    await applyPlatformOabAction(
      request.monitoredOabId,
      { action: "suspend", actor },
      db,
    );
  }
  await db.$transaction(async (tx) => {
    if (oab.sijStatus === "REQUESTED") {
      await tx.monitoredOab.update({
        where: { id: request.monitoredOabId },
        data: { sijStatus: "NONE" },
      });
    }
    await tx.sijActivationRequest.updateMany({
      where: { id: request.id, status: "OPEN" },
      data: { status: "DONE", closedAt: now },
    });
    // Ativação ainda aberta da mesma OAB deixa de valer, e o retroativo dela.
    const pending = await tx.sijActivationRequest.findMany({
      where: {
        monitoredOabId: request.monitoredOabId,
        operation: "ACTIVATE",
        status: "OPEN",
      },
      select: { id: true },
    });
    if (pending.length) {
      await tx.sijActivationRequest.updateMany({
        where: { id: { in: pending.map((p) => p.id) } },
        data: {
          status: "CANCELLED",
          closedAt: now,
          failureCode: "DEACTIVATED",
        },
      });
    }
    await tx.sijRetroUsage.updateMany({
      where: {
        activationRequest: { monitoredOabId: request.monitoredOabId },
        status: { in: ["AWAITING_PAYMENT", "WAITING_ACTIVATION", "QUEUED"] },
      },
      data: { status: "CANCELLED" },
    });
    await recordAudit(
      {
        actorId: null,
        tenantId: request.tenantId,
        action: "SIJ_DEACTIVATION_CONFIRM",
        entityType: "SijActivationRequest",
        entityId: request.id,
        changes: { by: actor.slice(0, 120) },
      },
      tx,
    );
  });
  return { status: "DONE", tenantId: request.tenantId, activatedNow: false };
}

/** Motivo para tirar a OAB do fornecedor, ou `null` se o escritório segue
 * com direito (pendência de pagamento e suspensão temporária NÃO contam:
 * só cancelamento, reembolso ou SIJ fora do plano). */
export function deactivationReason(tenant: {
  status: string;
  accessBlock: string | null;
  entitlements: unknown;
}): string | null {
  if (tenant.status === "CANCELED") return "SUBSCRIPTION_CANCELED";
  if (tenant.accessBlock === "refund") return "REFUND";
  if (tenant.entitlements !== null && tenant.entitlements !== undefined) {
    const modules = parseEntitlements(tenant.entitlements);
    if (!isResourceEnabled(modules, SIJ_RESOURCE)) return "SIJ_REMOVED";
  }
  return null;
}

/**
 * Reconciliação (cron): OAB pedida, cadastrada ou ativa no fornecedor de um
 * escritório que perdeu o direito vira um pedido de DESATIVAÇÃO para a
 * equipe (evita custo recorrente do fornecedor). Um por OAB (índice parcial).
 * Nada é desligado no fornecedor automaticamente: a equipe confirma.
 */
export async function reconcileVendorDeactivations(
  deps: { db?: Db; now?: Date } = {},
): Promise<{ created: number }> {
  const db = deps.db ?? prisma;
  const now = deps.now ?? new Date();
  const rows = await db.monitoredOab.findMany({
    where: { sijStatus: { in: IN_USE } },
    select: {
      id: true,
      tenantId: true,
      tenant: {
        select: { status: true, accessBlock: true, entitlements: true },
      },
    },
    take: 500,
  });
  let created = 0;
  for (const row of rows) {
    const reason = deactivationReason(row.tenant);
    if (!reason) continue;
    try {
      await db.sijActivationRequest.create({
        data: {
          tenantId: row.tenantId,
          monitoredOabId: row.id,
          operation: "DEACTIVATE",
          reason,
          idempotencyKey: `sij-deactivation:${randomUUID()}`,
          slaDueAt: new Date(now.getTime() + ACTIVATION_SLA_HOURS * 3_600_000),
          ticketNextAt: now,
        },
      });
      created++;
    } catch (error) {
      // Já existe desativação aberta para a OAB (índice parcial): nada a fazer.
      if (
        !(
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        )
      ) {
        throw error;
      }
    }
  }
  return { created };
}

/**
 * Retroativo adicional pago (ou contratado depois): a LeadForge confirma o
 * pagamento. Cria o uso se não existir; sem ativação, espera a ativação.
 * Pagamento repetido não cria outro uso nem muda um já em andamento.
 */
export async function confirmRetro(
  id: number,
  input: { actor: string; paymentRef?: string; months?: number },
  db: Db = prisma,
): Promise<{ retroStatus: string }> {
  const request = await loadRequest(db, id);
  if (request.status === "CANCELLED" || request.status === "FAILED") {
    throw new ActivationError("Pedido encerrado.", 409, "INVALID_TRANSITION");
  }
  const ready =
    request.status === "ACTIVATED" ? "QUEUED" : "WAITING_ACTIVATION";
  return db.$transaction(async (tx) => {
    const tenant = await tx.tenant.findUniqueOrThrow({
      where: { id: request.tenantId },
      select: { entitlements: true },
    });
    const months =
      input.months ?? sijPlanLimits(tenant.entitlements).retroMonths;
    const current = await tx.sijRetroUsage.findUnique({
      where: { activationRequestId: id },
      select: { id: true, status: true },
    });
    if (!current) {
      await tx.sijRetroUsage.create({
        data: {
          tenantId: request.tenantId,
          activationRequestId: id,
          kind: "PAID",
          months,
          status: ready,
          paymentRef: input.paymentRef?.slice(0, 120) ?? null,
        },
      });
      await tx.sijActivationRequest.update({
        where: { id },
        data: { retroRequested: true },
      });
    } else if (current.status === "AWAITING_PAYMENT") {
      await tx.sijRetroUsage.update({
        where: { id: current.id },
        data: {
          status: ready,
          paymentRef: input.paymentRef?.slice(0, 120) ?? null,
        },
      });
    }
    await recordAudit(
      {
        actorId: null,
        tenantId: request.tenantId,
        action: "SIJ_RETRO_CONFIRM",
        entityType: "SijActivationRequest",
        entityId: id,
        changes: {
          by: input.actor.slice(0, 120),
          paymentRef: input.paymentRef ?? null,
        },
      },
      tx,
    );
    const after = await tx.sijRetroUsage.findUniqueOrThrow({
      where: { activationRequestId: id },
      select: { status: true },
    });
    return { retroStatus: after.status };
  });
}

/**
 * Suspensão (OAB sai da distribuição; volta por novo pedido), cancelamento
 * (pedido encerrado e OAB suspensa ou devolvida a NONE) e falha do fornecedor
 * (pedido FAILED, OAB volta a NONE para poder pedir de novo).
 */
export async function closeActivation(
  id: number,
  input: {
    action: "suspend" | "cancel" | "failure";
    actor: string;
    code?: string;
  },
  db: Db = prisma,
  now: Date = new Date(),
): Promise<{ status: string; oabStatus: string }> {
  const request = await loadRequest(db, id);
  const oab = await db.monitoredOab.findUniqueOrThrow({
    where: { id: request.monitoredOabId },
    select: { sijStatus: true, uf: true, number: true },
  });
  if (input.action === "suspend") {
    if (oab.sijStatus !== "SUSPENDED") {
      await applyPlatformOabAction(
        request.monitoredOabId,
        { action: "suspend", actor: input.actor },
        db,
      );
    }
    return { status: request.status, oabStatus: "SUSPENDED" };
  }
  const nextStatus = input.action === "cancel" ? "CANCELLED" : "FAILED";
  if (request.status === nextStatus) {
    return { status: nextStatus, oabStatus: oab.sijStatus };
  }
  if (request.operation === "DEACTIVATE") {
    await db.sijActivationRequest.updateMany({
      where: { id, status: "OPEN" },
      data: {
        status: nextStatus,
        closedAt: now,
        failureCode: input.code?.slice(0, 60) ?? null,
      },
    });
    return { status: nextStatus, oabStatus: oab.sijStatus };
  }
  let oabStatus = oab.sijStatus;
  await db.$transaction(async (tx) => {
    if (oab.sijStatus === "ACTIVE") {
      oabStatus = "SUSPENDED";
    } else if (
      oab.sijStatus === "REQUESTED" ||
      oab.sijStatus === "REGISTERED"
    ) {
      oabStatus = "NONE";
      await tx.monitoredOab.update({
        where: { id: request.monitoredOabId },
        data: { sijStatus: "NONE" },
      });
    }
    await tx.sijActivationRequest.update({
      where: { id },
      data: {
        status: nextStatus,
        closedAt: now,
        failureCode: input.code?.slice(0, 60) ?? null,
      },
    });
    await tx.sijRetroUsage.updateMany({
      where: {
        activationRequestId: id,
        status: { in: ["AWAITING_PAYMENT", "WAITING_ACTIVATION", "QUEUED"] },
      },
      data: { status: "CANCELLED" },
    });
    await recordAudit(
      {
        actorId: null,
        tenantId: request.tenantId,
        action: `SIJ_ACTIVATION_${nextStatus}`,
        entityType: "SijActivationRequest",
        entityId: id,
        changes: { by: input.actor.slice(0, 120), code: input.code ?? null },
      },
      tx,
    );
  });
  if (oabStatus === "SUSPENDED" && oab.sijStatus === "ACTIVE") {
    await applyPlatformOabAction(
      request.monitoredOabId,
      { action: "suspend", actor: input.actor },
      db,
    );
  }
  // Etapa 3C (A5): ativação recusada pelo fornecedor é falha relevante para o
  // escritório (pode pedir de novo). Cancelamento não avisa. Nunca lança.
  if (nextStatus === "FAILED") {
    await notifyMonitoringFailure(
      {
        tenantId: request.tenantId,
        sourceKey: `activation-failed:${request.id}`,
        title: "Não foi possível ativar o monitoramento",
        body: `A ativação do monitoramento da OAB ${oab.uf} ${oab.number} não foi concluída. Você pode pedir de novo em Configurações.`,
      },
      db,
    );
  }
  return { status: nextStatus, oabStatus };
}

/* ------------------------- idempotência da ponte -------------------------- */

/**
 * Executa um comando da LeadForge uma vez por chave. Repetir a chave devolve a
 * resposta gravada, sem efeito. As operações também são idempotentes por si,
 * então uma corrida entre duas chamadas iguais não duplica nada.
 */
export async function withPlatformCommand(
  key: string,
  scope: string,
  run: () => Promise<{ status: number; body: Record<string, unknown> }>,
  db: Db = prisma,
): Promise<{ status: number; body: Record<string, unknown>; replay: boolean }> {
  const stored = await db.platformCommand.findUnique({ where: { key } });
  if (stored) {
    if (stored.scope !== scope) {
      return {
        status: 409,
        body: { ok: false, error: "IDEMPOTENCY_KEY_REUSED" },
        replay: true,
      };
    }
    return {
      status: stored.status,
      body: stored.response as Record<string, unknown>,
      replay: true,
    };
  }
  const result = await run();
  if (result.status < 500) {
    await db.platformCommand.createMany({
      data: [
        {
          key,
          scope,
          status: result.status,
          response: result.body as Prisma.InputJsonValue,
        },
      ],
      skipDuplicates: true,
    });
  }
  return { ...result, replay: false };
}
