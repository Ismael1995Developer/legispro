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
import type { Announcement, Communications, NewsItem } from "./leadforge";

export const RECEIPT_KINDS = ["dismissed", "read"] as const;
export type ReceiptKind = (typeof RECEIPT_KINDS)[number];

const FORMATS = ["STRIP", "CORNER", "MODAL"] as const;

export interface UserCommunications {
  announcements: Announcement[];
  news: (NewsItem & { read: boolean })[];
  unread: number;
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
  return {
    announcements,
    news,
    unread: news.filter((item) => !item.read).length,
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
