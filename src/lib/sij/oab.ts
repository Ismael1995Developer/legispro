/**
 * OAB dos advogados do escritório × OAB citada nas publicações do SIJ.
 *
 * O SIJ entrega as comunicações de quem tem OAB cadastrada na conta do
 * escritório; sem a OAB do advogado no Legispro não há como saber de quem é
 * cada publicação. Por isso a sincronização:
 *  - só roda se o escritório tem ao menos UMA OAB cadastrada;
 *  - só grava a publicação que cita a OAB de um advogado DESTE escritório
 *    (fail closed: item sem OAB identificável é ignorado, não atribuído).
 */
import { HUMAN_ONLY } from "@/lib/permissions/agent-policy";
import type { DbClient } from "@/lib/db-transaction";

export type NormalizedOab = string; // "RS:137760"

const UF = /^[A-Z]{2}$/;

/** UF + número → chave canônica; inválido → null. */
export function normalizeOab(
  uf: string | null | undefined,
  number: string | null | undefined,
): NormalizedOab | null {
  const state = (uf ?? "").trim().toUpperCase();
  const digits = (number ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (!UF.test(state) || digits.length < 1 || digits.length > 7) return null;
  return `${state}:${digits}`;
}

/** Texto livre ("OAB/RS 137.760", "137760/RS", "RS137760") → chave canônica. */
export function parseOabText(
  text: string | null | undefined,
): NormalizedOab | null {
  const value = (text ?? "").toUpperCase();
  const uf =
    value.match(/\b([A-Z]{2})\b/)?.[1] ?? value.match(/([A-Z]{2})\d/)?.[1];
  const number = value.match(/\d[\d.\s]*/)?.[0];
  return normalizeOab(uf, number);
}

interface SijPerson {
  inscricoesOab?: {
    principal?: { ufOab?: string | null; numeroOab?: string | null } | null;
    suplementares?: Array<{
      ufOab?: string | null;
      numeroOab?: string | null;
    }> | null;
  } | null;
}

/** Todas as OAB (principal e suplementares) de advogados/envolvidos do item. */
export function oabsOfSijItem(item: {
  advogados?: SijPerson[] | null;
  advogadosDestinatarios?: SijPerson[] | null;
  envolvidos?: SijPerson[] | null;
}): Set<NormalizedOab> {
  const out = new Set<NormalizedOab>();
  const people = [
    ...(item.advogados ?? []),
    ...(item.advogadosDestinatarios ?? []),
    ...(item.envolvidos ?? []),
  ];
  for (const person of people) {
    const principal = person.inscricoesOab?.principal;
    const main = normalizeOab(principal?.ufOab, principal?.numeroOab);
    if (main) out.add(main);
    for (const extra of person.inscricoesOab?.suplementares ?? []) {
      const key = normalizeOab(extra.ufOab, extra.numeroOab);
      if (key) out.add(key);
    }
  }
  return out;
}

export function itemMatchesOabs(
  itemOabs: ReadonlySet<NormalizedOab>,
  tenantOabs: ReadonlySet<NormalizedOab>,
): boolean {
  for (const oab of itemOabs) if (tenantOabs.has(oab)) return true;
  return false;
}

export interface TenantOabSummary {
  oabs: Set<NormalizedOab>;
  /** Pessoas (usuários e advogados parceiros) ativas SEM OAB — o painel avisa. */
  missing: Array<{ kind: "USER" | "LAWYER"; id: number; name: string }>;
}

/** OAB dos advogados do escritório: usuários com vínculo ativo e cadastro de
 * advogados (parceiros). Sempre filtrado por `tenantId`. */
export async function getTenantOabSummary(
  db: DbClient,
  tenantId: string,
): Promise<TenantOabSummary> {
  const [users, lawyers] = await Promise.all([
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
      select: { id: true, name: true, oab: true },
    }),
  ]);
  const oabs = new Set<NormalizedOab>();
  const missing: TenantOabSummary["missing"] = [];
  for (const user of users) {
    const key = normalizeOab(user.oabState, user.oabNumber);
    if (key) oabs.add(key);
    else missing.push({ kind: "USER", id: user.id, name: user.name });
  }
  for (const lawyer of lawyers) {
    const key = parseOabText(lawyer.oab);
    if (key) oabs.add(key);
    else missing.push({ kind: "LAWYER", id: lawyer.id, name: lawyer.name });
  }
  return { oabs, missing };
}
