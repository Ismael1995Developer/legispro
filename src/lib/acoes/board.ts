/**
 * A5.1C — recortes do quadro de Ações: indicadores de prazo e departamento.
 * Funções puras que montam `where`. O escopo (A5.1A/A5.1B) é somado por
 * quem chama, sempre com `AND`; nada aqui amplia o que a pessoa vê.
 */
import type { Prisma } from "@prisma/client";
import {
  addDaysToDateKey,
  saoPauloDateKey,
  startOfDateOnlyDay,
} from "@/lib/datas";
import { TERMINAL_ACTION_STAGE_KEYS } from "./constants";

/** Indicadores clicáveis do topo do quadro. */
export const ACTION_DUE_FILTERS = ["open", "late", "today", "week"] as const;
export type ActionDueFilter = (typeof ACTION_DUE_FILTERS)[number];

/** "Próximos vencimentos": de amanhã até daqui a 7 dias. */
export const UPCOMING_DAYS = 7;

export const ACTION_DUE_FILTER_LABELS: Record<ActionDueFilter, string> = {
  open: "Em andamento",
  late: "Atrasadas",
  today: "Vencem hoje",
  week: `Próximos ${UPCOMING_DAYS} dias`,
};

export type ActionBoardSummary = Record<ActionDueFilter, number>;

const OPEN: Prisma.LegalActionWhereInput = {
  stage: { key: { notIn: [...TERMINAL_ACTION_STAGE_KEYS] } },
};

/**
 * Recorte de prazo. Mesma regra do `isLate`: o prazo é DIA CIVIL em São
 * Paulo e ação encerrada (etapa terminal) nunca está atrasada nem vencendo.
 */
export function dueFilterWhere(
  due: ActionDueFilter,
  todayKey: string = saoPauloDateKey(),
): Prisma.LegalActionWhereInput {
  const day = (offset: number) =>
    startOfDateOnlyDay(addDaysToDateKey(todayKey, offset));
  switch (due) {
    case "late":
      return { AND: [OPEN, { dueDate: { lt: day(0) } }] };
    case "today":
      return { AND: [OPEN, { dueDate: { gte: day(0), lt: day(1) } }] };
    case "week":
      return {
        AND: [OPEN, { dueDate: { gte: day(1), lt: day(UPCOMING_DAYS + 1) } }],
      };
    default:
      return OPEN;
  }
}

/**
 * Departamento da ação: o do processo ligado a ela; sem processo, o do
 * cliente. A ação não tem departamento próprio (A5.1A deu departamento a
 * clientes e processos).
 */
export function actionDepartmentWhere(
  departmentId: number,
): Prisma.LegalActionWhereInput {
  return {
    OR: [
      { process: { departmentId } },
      { processId: null, client: { departmentId } },
    ],
  };
}

/** Junta condições com `AND`, sem nunca deixar uma sobrescrever a outra
 * (o spread de dois `where` com `OR` apagava a busca por texto). */
export function andWhere(
  ...parts: Array<Prisma.LegalActionWhereInput | undefined | null>
): Prisma.LegalActionWhereInput {
  const kept = parts.filter(
    (part): part is Prisma.LegalActionWhereInput =>
      !!part && Object.keys(part).length > 0,
  );
  if (kept.length === 0) return {};
  return kept.length === 1 ? kept[0] : { AND: kept };
}
