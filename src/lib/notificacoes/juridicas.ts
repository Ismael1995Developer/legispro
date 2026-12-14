/**
 * Etapa 3C (A5) — notificações jurídicas na Central de notificações.
 *
 * A Central (Feature-053) mostra os avisos da LeadForge (Financeiro e
 * Sistema, só administrador). Os avisos JURÍDICOS ficam aqui, no PostgreSQL do
 * próprio LegisPro (`LegalNotification`), e a mesma tela mostra os dois: o
 * conteúdo jurídico nunca sai para a LeadForge e o acesso é conferido de novo
 * a cada leitura.
 *
 * Eventos (só os que as fontes entregam de fato):
 * - PROCESSO_IDENTIFICADO: a A4 criou uma sugestão nova numa ingestão ao vivo;
 * - PUBLICACAO_NOVA: comunicação nova de processo cadastrado (substitui o
 *   lembrete da Feature-058.8, para não avisar duas vezes);
 * - MONITORAMENTO_ATIVADO: a plataforma ativou uma OAB do escritório;
 * - MONITORAMENTO_FALHA: a ativação de uma OAB falhou ou a busca retroativa
 *   parou depois de esgotar as tentativas.
 * Movimentação processual NÃO é evento: nenhuma fonte contratada a entrega.
 *
 * Regras:
 * - idempotência por (escritório, pessoa, tipo, origem estável), com
 *   `INSERT … ON CONFLICT DO NOTHING`: reprocessar ou rodar em paralelo não
 *   duplica; comunicações diferentes com o mesmo texto são origens diferentes;
 * - retroativo e comunicação antiga (fora de `NOTIFY_MAX_AGE_DAYS`) não avisam;
 * - preferência desligada impede os próximos avisos daquela categoria;
 * - nada aqui lança: uma falha de aviso nunca interrompe a ingestão jurídica;
 * - nenhum prazo é criado e nenhum aviso é marcado como urgente.
 */

import { HUMAN_ONLY } from "@/lib/permissions/agent-policy";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { DbClient } from "@/lib/db-transaction";
import {
  scopeContextFor,
  getEffectivePermissions,
} from "@/lib/permissions/repository";
import { can } from "@/lib/permissions/engine";
import { effectiveLegacyRole } from "@/lib/permissions/membership-rbac";
import type { PermissionScope } from "@/lib/permissions/catalog";
import {
  clientAccessOf,
  visibleClientIds,
  type ClientAccess,
  type ClientGrant,
} from "@/lib/processos/client-visibility";
import {
  isRecordInScope,
  isRoutedInScope,
  type ScopeContext,
} from "@/lib/permissions/scope-filters";
import {
  isResourceEnabled,
  parseEntitlements,
  type TenantModules,
} from "@/lib/modules/entitlements";

export const LEGAL_CATEGORIES = [
  "PROCESSOS",
  "PUBLICACOES",
  "MONITORAMENTO",
] as const;
export type LegalCategory = (typeof LEGAL_CATEGORIES)[number];

export const LEGAL_TYPES = {
  PROCESSO_IDENTIFICADO: "PROCESSOS",
  PUBLICACAO_NOVA: "PUBLICACOES",
  MONITORAMENTO_ATIVADO: "MONITORAMENTO",
  MONITORAMENTO_FALHA: "MONITORAMENTO",
} as const satisfies Record<string, LegalCategory>;
export type LegalType = keyof typeof LEGAL_TYPES;

export function isLegalCategory(value: string): value is LegalCategory {
  return (LEGAL_CATEGORIES as readonly string[]).includes(value);
}

/** Comunicação disponibilizada há mais que isso não gera aviso (retroativo,
 * redistribuição depois de ativar uma OAB, item que ficou preso na fila). */
export const NOTIFY_MAX_AGE_DAYS = 7;

/** Prefixo do id na Central: separa o aviso local do da LeadForge. */
export const LOCAL_ID_PREFIX = "lp_";

export const MONITORAMENTO_HREF = "/painel/configuracoes/publicacoes";
const ATUALIZACOES_HREF = "/painel/atualizacoes";

const dateBr = (d: Date) =>
  d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

export function isFresh(availableAt: Date | null, now: Date): boolean {
  if (!availableAt) return false;
  return (
    availableAt.getTime() >= now.getTime() - NOTIFY_MAX_AGE_DAYS * 86_400_000
  );
}

/* ------------------------------- permissões ------------------------------- */

/** Escopo de `processes:VIEW` da pessoa (ADMIN = ALL); `null` = sem acesso.
 * Sempre fresco do banco, como `requirePermission`. */
export async function processViewScope(
  userId: number,
  tenantId: string,
  role: string,
): Promise<PermissionScope | null> {
  // PR 1B: `role` é o papel do vínculo NESTE escritório (ver `activeMembers`
  // e `LegalViewer`), e as permissões também são as do vínculo.
  if (role === "ADMIN") return "ALL";
  const grant = can(
    await getEffectivePermissions(userId, tenantId),
    "processes",
    "VIEW",
  );
  return grant?.scope ?? null;
}

interface Member {
  userId: number;
  role: string;
}

/** Pessoas ativas no escritório (vínculo ativo e conta não suspensa). */
async function activeMembers(
  db: DbClient,
  tenantId: string,
  only?: number[],
): Promise<Member[]> {
  const rows = await db.tenantMembership.findMany({
    where: {
      tenantId,
      active: true,
      ...(only ? { userId: { in: only } } : {}),
      user: { ...HUMAN_ONLY, status: { notIn: ["INACTIVE", "SUSPENDED"] } },
    },
    // PR 1B: papel do vínculo deste escritório (fora de `ACTIVE` = AUTHOR).
    select: { userId: true, legacyRole: true, rbacStatus: true },
  });
  return rows.map((r) => ({
    userId: r.userId,
    role: effectiveLegacyRole(r),
  }));
}

async function tenantHasProcesses(
  db: DbClient,
  tenantId: string,
): Promise<boolean> {
  const tenant = await db.tenant.findFirst({
    where: { id: tenantId, status: "ACTIVE" },
    select: { entitlements: true },
  });
  return (
    !!tenant &&
    isResourceEnabled(parseEntitlements(tenant.entitlements), "processes")
  );
}

/* --------------------------------- emissão -------------------------------- */

interface EmitInput {
  tenantId: string;
  type: LegalType;
  sourceKey: string;
  title: string;
  body: string;
  href: string | null;
  processId?: number | null;
  discoveryId?: number | null;
  publicationId?: number | null;
  sensitive?: boolean;
}

/** Grava o aviso para cada destinatário que não desligou a categoria.
 * Devolve quantos avisos NOVOS foram criados. */
async function emit(
  db: DbClient,
  input: EmitInput,
  recipients: readonly number[],
): Promise<number> {
  const unique = [...new Set(recipients)];
  if (!unique.length) return 0;
  const category = LEGAL_TYPES[input.type];
  const off = await db.legalNotificationPreference.findMany({
    where: {
      tenantId: input.tenantId,
      category,
      enabled: false,
      userId: { in: unique },
    },
    select: { userId: true },
  });
  const muted = new Set(off.map((p) => p.userId));
  const to = unique.filter((id) => !muted.has(id));
  if (!to.length) return 0;
  const result = await db.legalNotification.createMany({
    data: to.map((userId) => ({
      tenantId: input.tenantId,
      userId,
      category,
      type: input.type,
      sourceKey: input.sourceKey,
      title: input.title.slice(0, 200),
      body: input.body.slice(0, 600),
      href: input.href,
      processId: input.processId ?? null,
      discoveryId: input.discoveryId ?? null,
      publicationId: input.publicationId ?? null,
      sensitive: input.sensitive === true,
    })),
    skipDuplicates: true,
  });
  return result.count;
}

/** Nada de exceção para quem chamou: o aviso é efeito secundário. */
async function safely(label: string, run: () => Promise<number>) {
  try {
    return await run();
  } catch (error) {
    console.error(`[notificacoes] falha ao avisar (${label})`, error);
    return 0;
  }
}

export interface PublicationForNotice {
  id: number;
  tenantId: string;
  processId: number | null;
  availableAt: Date;
  /** Categoria da classificação (SIGILOSO não mostra nada além do aviso). */
  category?: string | null;
}

/**
 * Comunicação nova de processo cadastrado: avisa o advogado responsável,
 * se ele ainda estiver ativo no escritório e puder ver processos. O texto da
 * comunicação nunca entra no aviso.
 */
export function notifyNewPublication(
  pub: PublicationForNotice,
  db: DbClient = prisma,
  now: Date = new Date(),
): Promise<number> {
  return safely("publicação", async () => {
    if (!pub.processId || !isFresh(pub.availableAt, now)) return 0;
    const process = await db.process.findFirst({
      where: { id: pub.processId, tenantId: pub.tenantId },
      select: { id: true, processNumber: true, responsibleLawyerId: true },
    });
    if (!process?.responsibleLawyerId) return 0;
    if (!(await tenantHasProcesses(db, pub.tenantId))) return 0;
    const [member] = await activeMembers(db, pub.tenantId, [
      process.responsibleLawyerId,
    ]);
    if (!member) return 0;
    // O responsável está no próprio escopo (SELF/ASSIGNED/DEPARTMENT/ALL):
    // basta ter `processes:VIEW`.
    if (!(await processViewScope(member.userId, pub.tenantId, member.role)))
      return 0;

    const sigiloso = pub.category === "SIGILOSO";
    // O CNJ e o cliente não vão no texto: a tela os mostra a partir do
    // processo (ver `attachIdentity`), com botão de copiar e sempre dentro do
    // acesso atual de quem lê.
    return emit(
      db,
      {
        tenantId: pub.tenantId,
        type: "PUBLICACAO_NOVA",
        sourceKey: `publication:${pub.id}`,
        title: sigiloso
          ? "Nova comunicação sigilosa em um processo seu"
          : "Nova publicação em um processo seu",
        body: sigiloso
          ? `Disponibilizada em ${dateBr(pub.availableAt)}. O conteúdo não é exibido aqui; abra o processo.`
          : `Disponibilizada em ${dateBr(pub.availableAt)}. Abra o processo para conferir.`,
        href: `/painel/processos/${process.id}`,
        processId: process.id,
        publicationId: pub.id,
        sensitive: sigiloso,
      },
      [member.userId],
    );
  });
}

export interface DiscoveryForNotice {
  id: number;
  processNumber: string;
  hasSigilosa: boolean;
  tribunal: string | null;
  lastAvailableAt: Date | null;
  status: string;
  /** A5.1B: distribuição; define quem pode ver e ser avisado. */
  routing?: string | null;
  departmentId?: number | null;
  responsibleUserId?: number | null;
  processId?: number | null;
}

/**
 * Sugestões NOVAS da A4 (criadas por uma ingestão ao vivo): avisa quem vê
 * todos os processos do escritório (administrador ou `processes:VIEW` com
 * escopo ALL). Processo identificado ainda não tem responsável, então
 * escopo restrito não o alcança. Sugestão ignorada ou cadastrada não avisa.
 */
export function notifyDiscoveredProcesses(
  tenantId: string,
  discoveries: readonly DiscoveryForNotice[],
  db: DbClient = prisma,
  now: Date = new Date(),
): Promise<number> {
  return safely("processo identificado", async () => {
    const fresh = discoveries.filter(
      (d) => d.status === "PENDENTE" && isFresh(d.lastAvailableAt, now),
    );
    if (!fresh.length) return 0;
    if (!(await tenantHasProcesses(db, tenantId))) return 0;
    // A5.1B: avisa exatamente quem pode VER a sugestão — escopo ALL, o
    // departamento de destino (DEPARTMENT), o responsável padrão e quem está
    // acima dele na hierarquia (SUBORDINATES). Em REVISAO, só quem vê tudo.
    const members = await activeMembers(db, tenantId);
    const viewers: Array<{
      userId: number;
      scope: PermissionScope;
      ctx: ScopeContext;
    }> = [];
    for (const m of members) {
      const scope = await processViewScope(m.userId, tenantId, m.role);
      if (scope) {
        viewers.push({
          userId: m.userId,
          scope,
          ctx: await scopeContextFor(m.userId, scope, tenantId),
        });
      }
    }
    if (!viewers.length) return 0;
    let created = 0;
    for (const d of fresh) {
      const record = {
        processId: d.processId ?? null,
        process: null,
        routing: d.routing ?? null,
        departmentId: d.departmentId ?? null,
        responsibleUserId: d.responsibleUserId ?? null,
      };
      const recipients = viewers
        .filter((v) => isRoutedInScope(v.scope, record, v.ctx))
        .map((v) => v.userId);
      if (!recipients.length) continue;
      // Comunicação sigilosa não fornece tribunal nem classe.
      const tribunal = d.hasSigilosa ? null : d.tribunal;
      created += await emit(
        db,
        {
          tenantId,
          type: "PROCESSO_IDENTIFICADO",
          sourceKey: `discovery:${d.id}`,
          title: "Novo processo identificado",
          body: `Um processo${tribunal ? ` do ${tribunal}` : ""} apareceu nas comunicações recebidas e ainda não está cadastrado. Revise em Processos identificados.`,
          href: ATUALIZACOES_HREF,
          discoveryId: d.id,
          sensitive: d.hasSigilosa,
        },
        recipients,
      );
    }
    return created;
  });
}

async function adminRecipients(db: DbClient, tenantId: string) {
  return (await activeMembers(db, tenantId))
    .filter((m) => m.role === "ADMIN")
    .map((m) => m.userId);
}

/** OAB ativada pela plataforma: avisa os administradores do escritório. Uma
 * vez por ativação (reativar depois de suspender é outro aviso). */
export function notifyMonitoringActivated(
  input: {
    tenantId: string;
    oabId: number;
    uf: string;
    number: string;
    activatedAt: Date;
  },
  db: DbClient = prisma,
): Promise<number> {
  return safely("monitoramento ativado", async () =>
    emit(
      db,
      {
        tenantId: input.tenantId,
        type: "MONITORAMENTO_ATIVADO",
        sourceKey: `oab-activated:${input.oabId}:${input.activatedAt.getTime()}`,
        title: "Monitoramento jurídico ativado",
        body: `A OAB ${input.uf} ${input.number} passou a ser monitorada. As novas comunicações aparecem em Atualizações processuais.`,
        href: MONITORAMENTO_HREF,
      },
      await adminRecipients(db, input.tenantId),
    ),
  );
}

/** Falha operacional relevante do monitoramento (ativação recusada ou busca
 * retroativa interrompida): avisa os administradores, sem detalhe técnico. */
export function notifyMonitoringFailure(
  input: {
    tenantId: string;
    sourceKey: string;
    title: string;
    body: string;
  },
  db: DbClient = prisma,
): Promise<number> {
  return safely("falha no monitoramento", async () =>
    emit(
      db,
      {
        tenantId: input.tenantId,
        type: "MONITORAMENTO_FALHA",
        sourceKey: input.sourceKey,
        title: input.title,
        body: input.body,
        href: MONITORAMENTO_HREF,
      },
      await adminRecipients(db, input.tenantId),
    ),
  );
}

/* --------------------------------- leitura -------------------------------- */

export interface LegalViewer {
  tenantId: string;
  userId: number;
  role: string;
  modules: TenantModules;
}

/** Mesmo formato do aviso da LeadForge (`NotificationView`). */
export interface LegalNotificationView {
  id: string;
  category: LegalCategory;
  critical: false;
  priority: 0;
  title: string;
  body: string;
  href: string | null;
  createdAt: string;
  readAt: string | null;
  archivedAt: string | null;
  /** Identificação do processo, lida na hora e só de registro acessível. */
  identity?: {
    /** Nulo se não há cliente ou se a pessoa não pode vê-lo. */
    clientName: string | null;
    clientAccess: ClientAccess;
    processNumber: string | null;
  };
}

type Row = Prisma.LegalNotificationGetPayload<object>;

/**
 * Filtra o que a pessoa ainda pode ver AGORA: permissão, escopo do processo,
 * módulo do plano e origem existente no escritório. Perdeu o acesso, o aviso
 * some (inclusive da contagem).
 */
async function visibleRows(
  db: DbClient,
  viewer: LegalViewer,
  rows: Row[],
): Promise<Row[]> {
  if (!rows.length) return rows;
  const processesOn = isResourceEnabled(viewer.modules, "processes");
  const needsProcessAccess = rows.some((r) => r.category !== "MONITORAMENTO");
  const scope =
    processesOn && needsProcessAccess
      ? await processViewScope(viewer.userId, viewer.tenantId, viewer.role)
      : null;
  const ctx = await scopeContextFor(
    viewer.userId,
    scope ?? "SELF",
    viewer.tenantId,
  );
  const ids = (pick: (r: Row) => number | null) => [
    ...new Set(rows.map(pick).filter((v): v is number => v !== null)),
  ];
  const [processes, discoveries, publications] = scope
    ? await Promise.all([
        db.process.findMany({
          where: {
            tenantId: viewer.tenantId,
            id: { in: ids((r) => r.processId) },
          },
          select: {
            id: true,
            responsibleLawyerId: true,
            departmentId: true,
            departmentSource: true,
          },
        }),
        db.processDiscovery.findMany({
          where: {
            tenantId: viewer.tenantId,
            id: { in: ids((r) => r.discoveryId) },
          },
          select: {
            id: true,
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
        }),
        db.courtPublication.findMany({
          where: {
            tenantId: viewer.tenantId,
            id: { in: ids((r) => r.publicationId) },
          },
          select: { id: true },
        }),
      ])
    : [[], [], []];
  const owner = new Map(processes.map((p) => [p.id, p]));
  const discoveryById = new Map(discoveries.map((d) => [d.id, d]));
  const publicationIds = new Set(publications.map((p) => p.id));

  return rows.filter((r) => {
    if (r.category === "MONITORAMENTO") return viewer.role === "ADMIN";
    if (!scope) return false;
    if (r.category === "PROCESSOS") {
      // A5.1B: a mesma regra da lista "Processos identificados".
      const discovery =
        r.discoveryId !== null ? discoveryById.get(r.discoveryId) : undefined;
      return !!discovery && isRoutedInScope(scope, discovery, ctx);
    }
    // PUBLICACOES: o processo continua no escritório e no escopo da pessoa.
    if (r.processId === null || !owner.has(r.processId)) return false;
    if (r.publicationId === null || !publicationIds.has(r.publicationId)) {
      return false;
    }
    // A5.1A: escopo do processo (responsável ou departamento).
    return isRecordInScope(scope, owner.get(r.processId)!, ctx);
  });
}

type Identity = NonNullable<LegalNotificationView["identity"]>;

/** `clients:VIEW` da pessoa (ADMIN = tudo); `null` = sem acesso a clientes. */
async function clientViewGrant(
  viewer: LegalViewer,
): Promise<ClientGrant | null> {
  if (viewer.role === "ADMIN") {
    return {
      scope: "ALL",
      ctx: { userId: viewer.userId, departmentPeerIds: [] },
    };
  }
  const grant = can(
    await getEffectivePermissions(viewer.userId, viewer.tenantId),
    "clients",
    "VIEW",
  );
  if (!grant) return null;
  return {
    scope: grant.scope,
    ctx: await scopeContextFor(viewer.userId, grant.scope, viewer.tenantId),
  };
}

/**
 * Cliente vinculado e CNJ de cada aviso, em 2 consultas para a página toda
 * (sem N+1). Só recebe linhas já aprovadas por `visibleRows`, ou seja,
 * dentro do escritório e do escopo atual da pessoa. Aviso de processo
 * identificado ainda não tem cliente: a tela mostra "Cliente não vinculado".
 */
async function attachIdentity(
  db: DbClient,
  viewer: LegalViewer,
  rows: Row[],
): Promise<Map<string, Identity>> {
  const out = new Map<string, Identity>();
  const processIds = [
    ...new Set(rows.map((r) => r.processId).filter((v) => v !== null)),
  ] as number[];
  const discoveryIds = [
    ...new Set(rows.map((r) => r.discoveryId).filter((v) => v !== null)),
  ] as number[];
  const [processes, discoveries] = await Promise.all([
    processIds.length
      ? db.process.findMany({
          where: { tenantId: viewer.tenantId, id: { in: processIds } },
          select: {
            id: true,
            processNumber: true,
            client: { select: { id: true, name: true } },
          },
        })
      : [],
    discoveryIds.length
      ? db.processDiscovery.findMany({
          where: { tenantId: viewer.tenantId, id: { in: discoveryIds } },
          select: { id: true, processNumber: true },
        })
      : [],
  ]);
  // Nome do cliente só com `clients:VIEW` no escopo da pessoa: uma consulta.
  const clientGrant = await clientViewGrant(viewer);
  const visibleClients = await visibleClientIds(
    viewer.tenantId,
    processes.flatMap((p) => (p.client ? [p.client.id] : [])),
    clientGrant,
    db,
  );
  const byProcess = new Map(processes.map((p) => [p.id, p]));
  const byDiscovery = new Map(discoveries.map((d) => [d.id, d]));
  for (const r of rows) {
    const p = r.processId !== null ? byProcess.get(r.processId) : undefined;
    const d =
      r.discoveryId !== null ? byDiscovery.get(r.discoveryId) : undefined;
    if (p) {
      const clientAccess = clientAccessOf(p.client?.id, visibleClients);
      out.set(r.id, {
        clientName: clientAccess === "ok" ? (p.client?.name ?? null) : null,
        clientAccess,
        processNumber: p.processNumber,
      });
    } else if (d) {
      out.set(r.id, {
        clientName: null,
        clientAccess: "unlinked",
        processNumber: d.processNumber,
      });
    }
  }
  return out;
}

function toView(r: Row, identity?: Identity): LegalNotificationView {
  return {
    ...(identity ? { identity } : {}),
    id: `${LOCAL_ID_PREFIX}${r.id}`,
    category: r.category as LegalCategory,
    critical: false,
    priority: 0,
    title: r.title,
    body: r.body,
    href: r.href,
    createdAt: r.createdAt.toISOString(),
    readAt: r.readAt?.toISOString() ?? null,
    archivedAt: r.archivedAt?.toISOString() ?? null,
  };
}

/** Teto de linhas lidas por consulta antes do filtro de acesso. */
const SCAN_CAP = 200;

export async function listLegalNotifications(
  viewer: LegalViewer,
  input: { category?: LegalCategory; archived?: boolean; limit?: number } = {},
  db: DbClient = prisma,
): Promise<LegalNotificationView[]> {
  const limit = Math.min(100, Math.max(1, input.limit ?? 50));
  const rows = await db.legalNotification.findMany({
    where: {
      tenantId: viewer.tenantId,
      userId: viewer.userId,
      archivedAt: input.archived ? { not: null } : null,
      ...(input.category ? { category: input.category } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: Math.min(SCAN_CAP, limit * 2),
  });
  const visible = (await visibleRows(db, viewer, rows)).slice(0, limit);
  const identities = await attachIdentity(db, viewer, visible);
  return visible.map((r) => toView(r, identities.get(r.id)));
}

export async function countUnreadLegal(
  viewer: LegalViewer,
  db: DbClient = prisma,
): Promise<number> {
  const rows = await db.legalNotification.findMany({
    where: {
      tenantId: viewer.tenantId,
      userId: viewer.userId,
      archivedAt: null,
      readAt: null,
    },
    orderBy: { createdAt: "desc" },
    take: SCAN_CAP,
  });
  return (await visibleRows(db, viewer, rows)).length;
}

/** `id` com ou sem o prefixo `lp_`. Só a própria pessoa no próprio
 * escritório; devolve `false` se não achou. */
export async function updateLegalNotification(
  viewer: Pick<LegalViewer, "tenantId" | "userId">,
  id: string,
  action: "ler" | "arquivar",
  db: DbClient = prisma,
  now: Date = new Date(),
): Promise<boolean> {
  const raw = id.startsWith(LOCAL_ID_PREFIX)
    ? id.slice(LOCAL_ID_PREFIX.length)
    : id;
  const where = { id: raw, tenantId: viewer.tenantId, userId: viewer.userId };
  const found = await db.legalNotification.findFirst({
    where,
    select: { id: true },
  });
  if (!found) return false;
  await db.legalNotification.updateMany({
    where:
      action === "ler"
        ? { ...where, readAt: null }
        : { ...where, archivedAt: null },
    data: action === "ler" ? { readAt: now } : { archivedAt: now },
  });
  return true;
}

export async function markAllLegalRead(
  viewer: Pick<LegalViewer, "tenantId" | "userId">,
  db: DbClient = prisma,
  now: Date = new Date(),
): Promise<number> {
  const result = await db.legalNotification.updateMany({
    where: {
      tenantId: viewer.tenantId,
      userId: viewer.userId,
      readAt: null,
    },
    data: { readAt: now },
  });
  return result.count;
}

export interface LegalPreferenceView {
  category: LegalCategory;
  enabled: boolean;
  locked: false;
}

export async function getLegalPreferences(
  viewer: Pick<LegalViewer, "tenantId" | "userId">,
  db: DbClient = prisma,
): Promise<LegalPreferenceView[]> {
  const rows = await db.legalNotificationPreference.findMany({
    where: { tenantId: viewer.tenantId, userId: viewer.userId },
    select: { category: true, enabled: true },
  });
  const byCategory = new Map(rows.map((r) => [r.category, r.enabled]));
  return LEGAL_CATEGORIES.map((category) => ({
    category,
    enabled: byCategory.get(category) ?? true,
    locked: false,
  }));
}

export async function setLegalPreference(
  viewer: Pick<LegalViewer, "tenantId" | "userId">,
  category: LegalCategory,
  enabled: boolean,
  db: DbClient = prisma,
): Promise<void> {
  await db.legalNotificationPreference.upsert({
    where: {
      tenantId_userId_category: {
        tenantId: viewer.tenantId,
        userId: viewer.userId,
        category,
      },
    },
    create: {
      tenantId: viewer.tenantId,
      userId: viewer.userId,
      category,
      enabled,
    },
    update: { enabled },
  });
}
