/**
 * A5.6 — gravação dos direitos vindos da ponte LeadForge → LegisPro.
 *
 * Garantias:
 *  - Fora de ordem: cada envio pode trazer `syncedAt` (instante em que a
 *    LeadForge calculou o direito). Envio MAIS ANTIGO que o gravado é
 *    ignorado — uma sincronização atrasada não desfaz um upgrade nem
 *    devolve cota de um extra vencido. Sem `syncedAt` (ponte antiga) o
 *    envio vale, como sempre valeu.
 *  - Idempotência: mesmo conteúdo não regrava nem audita de novo.
 *  - Auditoria: toda mudança real de módulos/limites gera uma linha em
 *    `AuditLog` (só módulos e números; nenhum segredo nem dado pessoal).
 *  - Concorrência: duas gravações do mesmo escritório se serializam por
 *    trava de transação.
 */
import type { Prisma } from "@prisma/client";
import { recordAudit } from "@/lib/audit";
import { commercialModeOf, type CommercialMode } from "./read-only";

export type StoredEntitlements = {
  modules: string[];
  limits?: Record<string, number>;
  /** Recursos avulsos ligados (ex.: `ai_connect`); ausente = nenhum. */
  features?: string[];
  /** Somente leitura decidido pela LeadForge; ausente = normal. */
  mode?: "read_only";
  sync?: { at: string };
};

export function parseSyncedAt(value: unknown): Date | null {
  if (typeof value !== "string" || value.length > 40) return null;
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return null;
  // Relógio da origem à frente do nosso: não aceita data do futuro, ou um
  // envio errado travaria todos os seguintes.
  if (at.getTime() > Date.now() + 5 * 60_000) return null;
  return at;
}

export function storedSyncAt(raw: unknown): Date | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const sync = (raw as { sync?: unknown }).sync;
  if (!sync || typeof sync !== "object") return null;
  return parseSyncedAt((sync as { at?: unknown }).at);
}

/** O envio é mais antigo que o que já está gravado? */
export function isStaleSync(stored: unknown, incoming: Date | null): boolean {
  if (!incoming) return false;
  const current = storedSyncAt(stored);
  return current !== null && incoming.getTime() < current.getTime();
}

function canonical(e: unknown): string {
  if (!e || typeof e !== "object" || Array.isArray(e)) return "null";
  const body = e as { modules?: unknown; limits?: unknown };
  const features = featuresOf(e).sort();
  const modules = Array.isArray(body.modules)
    ? [...(body.modules as string[])].sort()
    : [];
  const limits =
    body.limits && typeof body.limits === "object"
      ? Object.fromEntries(
          Object.entries(body.limits as Record<string, number>).sort(
            ([a], [b]) => a.localeCompare(b),
          ),
        )
      : {};
  return JSON.stringify({
    modules,
    limits,
    features,
    mode: commercialModeOf(e),
  });
}

function featuresOf(e: object): string[] {
  const features = (e as { features?: unknown }).features;
  return Array.isArray(features) ? [...(features as string[])] : [];
}

export function sameEntitlements(a: unknown, b: unknown): boolean {
  return canonical(a) === canonical(b);
}

export type ApplyOutcome = "created" | "changed" | "unchanged" | "stale";

/**
 * Grava os direitos de um escritório que JÁ existe. Chamar dentro de
 * transação (a trava vale até o commit).
 */
export async function applyBridgeEntitlements(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    next: { modules: string[]; limits?: object; features?: string[] };
    /** Modo comercial enviado pela ponte; ausente = normal. */
    mode?: CommercialMode;
    syncedAt: Date | null;
    source: "provision" | "entitlements" | "regularizacao";
  },
): Promise<ApplyOutcome> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"legispro:entitlements"}), hashtext(${input.tenantId}))`;
  const current = await tx.tenant.findUnique({
    where: { id: input.tenantId },
    select: { entitlements: true },
  });
  const before = current?.entitlements ?? null;
  if (isStaleSync(before, input.syncedAt)) return "stale";

  const body: StoredEntitlements = {
    modules: input.next.modules,
    ...(input.next.limits && Object.keys(input.next.limits).length > 0
      ? { limits: input.next.limits as Record<string, number> }
      : {}),
    ...(input.next.features?.length ? { features: input.next.features } : {}),
    ...(input.mode === "read_only" ? { mode: "read_only" as const } : {}),
    ...(input.syncedAt ? { sync: { at: input.syncedAt.toISOString() } } : {}),
  };
  const same = sameEntitlements(before, body);
  const sameStamp =
    input.syncedAt === null ||
    storedSyncAt(before)?.getTime() === input.syncedAt.getTime();
  if (same && sameStamp) return "unchanged";

  await tx.tenant.update({
    where: { id: input.tenantId },
    data: { entitlements: body as unknown as Prisma.InputJsonValue },
  });
  if (!same) {
    await recordAudit(
      {
        tenantId: input.tenantId,
        action: "tenant.entitlements.sync",
        entityType: "Tenant",
        entityId: input.tenantId,
        changes: {
          source: input.source,
          before: summarize(before),
          after: summarize(body),
        } as unknown as Prisma.InputJsonValue,
      },
      tx,
    );
  }
  return same ? "unchanged" : before === null ? "created" : "changed";
}

function summarize(e: unknown): Prisma.InputJsonValue | null {
  if (!e || typeof e !== "object" || Array.isArray(e)) return null;
  const body = e as { modules?: unknown; limits?: unknown };
  return {
    mode: commercialModeOf(e),
    modules: Array.isArray(body.modules) ? (body.modules as string[]) : [],
    limits:
      body.limits && typeof body.limits === "object"
        ? (body.limits as Record<string, number>)
        : {},
    features: featuresOf(e),
  };
}
