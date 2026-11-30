/**
 * Anúncios e novidades por usuário (Bug-033). A LeadForge diz O QUE o
 * escritório vê; aqui se aplica o que ESTE usuário já fechou ou leu
 * (`AnnouncementReceipt`), sempre no tenant da sessão.
 *
 * Regra igual à do LeadForge Flow: no máximo um aviso por formato (faixa,
 * cartão, popup) — o primeiro da lista que o usuário ainda não fechou; a lista
 * já vem ordenada por prioridade.
 */

import type { PrismaClient } from "@prisma/client";
import type {
  Announcement,
  Communications,
  MaintenanceNotice,
  NewsItem,
} from "./leadforge";

/**
 * `dismissed`/`read`: anúncios e novidades (Bug-033).
 * `seen`/`acknowledged`: aviso de manutenção (Feature-064). Exibido = `seen`
 * (não volta sozinho); "Entendi", X ou Esc = `acknowledged` (ciência).
 */
export const RECEIPT_KINDS = [
  "dismissed",
  "read",
  "seen",
  "acknowledged",
] as const;
export type ReceiptKind = (typeof RECEIPT_KINDS)[number];

const FORMATS = ["STRIP", "CORNER", "MODAL"] as const;

export interface UserMaintenance extends MaintenanceNotice {
  seen: boolean;
  acknowledged: boolean;
}

export interface UserCommunications {
  announcements: Announcement[];
  news: (NewsItem & { read: boolean })[];
  unread: number;
  /** Histórico: todos os avisos de manutenção vigentes, com a marca do usuário. */
  maintenance: UserMaintenance[];
  /** O único aviso a abrir sozinho agora (com pop-up e ainda não exibido). */
  maintenancePopup: MaintenanceNotice | null;
}

/** Puro: aplica as marcas do usuário ao que a LeadForge publicou. */
export function applyReceipts(
  data: Communications,
  receipts: ReadonlyMap<string, ReceiptKind>,
): UserCommunications {
  const announcements = FORMATS.flatMap((format) => {
    const first = data.announcements.find(
      (item) => item.format === format && !receipts.has(item.id),
    );
    return first ? [first] : [];
  });
  const news = data.news.map((item) => ({
    ...item,
    read: receipts.has(item.id),
  }));
  const maintenance = data.maintenance.map((item) => {
    const kind = receipts.get(item.id);
    return {
      ...item,
      seen: kind === "seen" || kind === "acknowledged",
      acknowledged: kind === "acknowledged",
    };
  });
  // Um pop-up por vez; os demais esperam a próxima carga (a lista já vem na
  // ordem da manutenção mais próxima). Desativado ou expirado (`live` false)
  // nunca abre: fica só no histórico.
  const popup = maintenance.find(
    (item) => item.live && item.showPopup && !item.seen,
  );
  return {
    announcements,
    news,
    unread: news.filter((item) => !item.read).length,
    maintenance,
    maintenancePopup: popup
      ? {
          id: popup.id,
          title: popup.title,
          body: popup.body,
          startsAt: popup.startsAt,
          endsAt: popup.endsAt,
          showPopup: popup.showPopup,
          publishedAt: popup.publishedAt,
          live: popup.live,
        }
      : null,
  };
}

type Db = Pick<PrismaClient, "announcementReceipt">;

export async function loadReceipts(
  db: Db,
  input: { tenantId: string; userId: number; ids: string[] },
): Promise<Map<string, ReceiptKind>> {
  if (input.ids.length === 0) return new Map();
  const rows = await db.announcementReceipt.findMany({
    where: {
      tenantId: input.tenantId,
      userId: input.userId,
      announcementId: { in: input.ids },
    },
    select: { announcementId: true, kind: true },
  });
  return new Map(
    rows.map((row) => [row.announcementId, row.kind as ReceiptKind]),
  );
}

/**
 * Marca anúncios como fechados/lidos para o usuário. Só ids que a LeadForge
 * publicou para ESTE escritório agora (`allowed`): o cliente não grava id
 * arbitrário. Idempotente (duplo clique não duplica).
 */
export async function recordReceipts(
  db: Db,
  input: {
    tenantId: string;
    userId: number;
    ids: string[];
    allowed: ReadonlySet<string>;
    kind: ReceiptKind;
  },
): Promise<number> {
  const ids = [...new Set(input.ids)].filter((id) => input.allowed.has(id));
  if (ids.length === 0) return 0;
  const result = await db.announcementReceipt.createMany({
    data: ids.map((announcementId) => ({
      tenantId: input.tenantId,
      userId: input.userId,
      announcementId,
      kind: input.kind,
    })),
    skipDuplicates: true,
  });
  return result.count;
}

/**
 * Marcas de manutenção do usuário (Feature-064), em QUALQUER escritório dele.
 * A ciência é da pessoa: quem confirmou no escritório A não vê o mesmo aviso
 * de novo no B. A chave única já é (usuário, aviso). Só ids publicados agora
 * para o escritório da sessão são consultados, e só as marcas do próprio
 * usuário.
 */
export async function loadMaintenanceReceipts(
  db: Db,
  input: { userId: number; ids: string[] },
): Promise<Map<string, ReceiptKind>> {
  if (input.ids.length === 0) return new Map();
  const rows = await db.announcementReceipt.findMany({
    where: {
      userId: input.userId,
      announcementId: { in: input.ids },
      kind: { in: ["seen", "acknowledged"] },
    },
    select: { announcementId: true, kind: true },
  });
  return new Map(
    rows.map((row) => [row.announcementId, row.kind as ReceiptKind]),
  );
}

/**
 * Grava `seen` (exibido) ou `acknowledged` (ciência) de UM aviso de manutenção
 * publicado agora para o escritório (`allowed`). Idempotente e só para a
 * frente: `seen` nunca rebaixa `acknowledged`, e repetir não duplica (chave
 * única usuário + aviso). Devolve se algo mudou.
 */
export async function recordMaintenanceReceipt(
  db: Db,
  input: {
    tenantId: string;
    userId: number;
    id: string;
    allowed: ReadonlySet<string>;
    kind: "seen" | "acknowledged";
  },
): Promise<boolean> {
  if (!input.allowed.has(input.id)) return false;
  const created = await db.announcementReceipt.createMany({
    data: [
      {
        tenantId: input.tenantId,
        userId: input.userId,
        announcementId: input.id,
        kind: input.kind,
      },
    ],
    skipDuplicates: true,
  });
  if (created.count > 0 || input.kind === "seen") return created.count > 0;
  // Já existia (exibido antes): sobe para ciência, uma vez só.
  const upgraded = await db.announcementReceipt.updateMany({
    where: {
      userId: input.userId,
      announcementId: input.id,
      kind: "seen",
    },
    data: { kind: "acknowledged" },
  });
  return upgraded.count > 0;
}

/**
 * Números de um aviso, somados entre escritórios (ponte para a Gestão SaaS).
 * Alcançados = viram (seen ou acknowledged); confirmados = acknowledged. Só
 * contagem: nenhum usuário nem escritório sai daqui.
 */
export async function countMaintenanceReceipts(
  db: Db,
  ids: string[],
): Promise<{ id: string; reached: number; acknowledged: number }[]> {
  if (ids.length === 0) return [];
  const rows = await db.announcementReceipt.groupBy({
    by: ["announcementId", "kind"],
    where: {
      announcementId: { in: ids },
      kind: { in: ["seen", "acknowledged"] },
    },
    _count: { _all: true },
  });
  return ids.map((id) => {
    const of = (kind: string) =>
      rows.find((row) => row.announcementId === id && row.kind === kind)?._count
        ._all ?? 0;
    const acknowledged = of("acknowledged");
    return { id, reached: of("seen") + acknowledged, acknowledged };
  });
}
