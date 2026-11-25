import type { Prisma } from "@prisma/client";

/** Ordem da listagem de ações. `due_asc` é o padrão (prazo mais próximo). */
export const ACTION_SORTS = [
  "due_asc",
  "due_desc",
  "alpha_client",
  "alpha_title",
  "created_desc",
  "created_asc",
  "priority",
  "updated_desc",
] as const;

export type ActionSort = (typeof ACTION_SORTS)[number];

export const ACTION_SORT_LABELS: Record<ActionSort, string> = {
  due_asc: "Prazo (mais próximo)",
  due_desc: "Prazo (mais distante)",
  alpha_client: "Alfabética (cliente)",
  alpha_title: "Alfabética (título)",
  created_desc: "Criação (mais recente)",
  created_asc: "Criação (mais antiga)",
  priority: "Prioridade (urgente primeiro)",
  updated_desc: "Atualização (mais recente)",
};

const tie = { id: "asc" as const };

/**
 * Ordem no banco. Sem prazo fica por último nos dois sentidos de prazo.
 * Prioridade não entra aqui: o texto "urgente" não ordena na frente de "alta".
 */
export function legalActionOrderBy(
  sort: ActionSort,
): Prisma.LegalActionOrderByWithRelationInput[] {
  switch (sort) {
    case "due_desc":
      return [{ dueDate: { sort: "desc", nulls: "last" } }, tie];
    case "alpha_client":
      return [{ client: { name: "asc" } }, { title: "asc" }, tie];
    case "alpha_title":
      return [{ title: "asc" }, tie];
    case "created_desc":
      return [{ createdAt: "desc" }, tie];
    case "created_asc":
      return [{ createdAt: "asc" }, tie];
    case "updated_desc":
      return [{ updatedAt: "desc" }, tie];
    default:
      return [{ dueDate: { sort: "asc", nulls: "last" } }, tie];
  }
}

const PRIORITY_RANK: Record<string, number> = {
  urgente: 0,
  alta: 1,
  normal: 2,
  baixa: 3,
};

/** Urgente primeiro; empate pelo prazo mais próximo; sem prazo por último. */
export function compareByPriority(
  a: { id: number; priority: string; dueDate: Date | null },
  b: { id: number; priority: string; dueDate: Date | null },
): number {
  const rank =
    (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9);
  if (rank !== 0) return rank;
  const ad = a.dueDate?.getTime() ?? Number.POSITIVE_INFINITY;
  const bd = b.dueDate?.getTime() ?? Number.POSITIVE_INFINITY;
  if (ad !== bd) return ad - bd;
  return a.id - b.id;
}
