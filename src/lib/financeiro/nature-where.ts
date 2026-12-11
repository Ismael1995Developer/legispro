/**
 * Filtro Prisma pela natureza EFETIVA — a mesma regra de `resolveEntryNature`
 * traduzida em SQL, para o drill-down da DRE abrir exatamente os lançamentos
 * que compõem a linha (inclusive os antigos, com `nature` nula).
 */
import type { Prisma } from "@prisma/client";
import {
  CATEGORY_NATURE,
  isNatureCompatible,
  type EntryNature,
} from "./nature";

type EntryType = "receita" | "despesa";

const partnerLinked: Prisma.FinancialEntryWhereInput = {
  OR: [
    { partnerLawyerId: { not: null } },
    { partnerPayoutInstallmentId: { not: null } },
  ],
};
const noPartnerLink: Prisma.FinancialEntryWhereInput = {
  partnerLawyerId: null,
  partnerPayoutInstallmentId: null,
};

/** Categorias que, para este tipo, inferem alguma natureza. */
function mappedCategories(type: EntryType): string[] {
  return Object.entries(CATEGORY_NATURE)
    .filter(([, nature]) => isNatureCompatible(type, nature))
    .map(([category]) => category);
}

function categoriesFor(type: EntryType, nature: EntryNature): string[] {
  return Object.entries(CATEGORY_NATURE)
    .filter(
      ([, mapped]) => mapped === nature && isNatureCompatible(type, mapped),
    )
    .map(([category]) => category);
}

function inferredWhere(
  type: EntryType,
  nature: EntryNature,
): Prisma.FinancialEntryWhereInput[] {
  const legacy = { type, nature: null } as const;
  // Despesa ligada a repasse é sempre repasse; as demais regras a excluem.
  const unlinked = type === "despesa" ? noPartnerLink : {};
  const out: Prisma.FinancialEntryWhereInput[] = [];
  if (type === "despesa" && nature === "repasse_parceiro") {
    out.push({ ...legacy, ...partnerLinked });
  }
  const categories = categoriesFor(type, nature);
  if (categories.length) {
    out.push({ ...legacy, ...unlinked, category: { in: categories } });
  }
  const fallback =
    type === "receita" ? "receita_outros" : "despesa_operacional";
  if (nature === fallback) {
    out.push({
      ...legacy,
      ...unlinked,
      OR: [{ category: null }, { category: { notIn: mappedCategories(type) } }],
    });
  }
  return out;
}

export function natureWhere(
  natures: readonly EntryNature[],
  type?: EntryType,
): Prisma.FinancialEntryWhereInput {
  const types: EntryType[] = type ? [type] : ["receita", "despesa"];
  const or: Prisma.FinancialEntryWhereInput[] = [];
  for (const t of types) {
    const compatible = natures.filter((n) => isNatureCompatible(t, n));
    if (!compatible.length) continue;
    or.push({ type: t, nature: { in: compatible } });
    for (const nature of compatible) or.push(...inferredWhere(t, nature));
  }
  // Nenhuma natureza compatível: filtro que não devolve nada (nunca "tudo").
  return or.length ? { OR: or } : { id: -1 };
}
