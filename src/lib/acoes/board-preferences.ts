/**
 * A5.1C — como cada pessoa prefere ver o quadro de Ações, POR ESCRITÓRIO.
 *
 * Fica em `User.dashboardPreferences.actionsBoard[tenantId]`: o JSON de
 * preferências de tela que já existe, sem migration. Quem pertence a dois
 * escritórios guarda uma preferência em cada um. Só exibição: nada aqui
 * muda o que a pessoa pode ver.
 */
import { z } from "zod";
import { ACTION_SORTS, type ActionSort } from "./sort";

export const ACTION_BOARD_VIEWS = ["kanban", "compact", "list"] as const;
export type ActionBoardView = (typeof ACTION_BOARD_VIEWS)[number];

export const ACTION_BOARD_VIEW_LABELS: Record<ActionBoardView, string> = {
  kanban: "Kanban",
  compact: "Compacto",
  list: "Lista",
};

export interface ActionBoardPreferences {
  view: ActionBoardView;
  sort: ActionSort;
  /** KEY do fluxo (estável entre ambientes); nulo = escolha padrão. */
  pipelineKey: string | null;
  /** "Minhas ações" ligado. */
  mine: boolean;
}

export const DEFAULT_ACTION_BOARD_PREFERENCES: ActionBoardPreferences = {
  view: "kanban",
  sort: "due_asc",
  pipelineKey: null,
  mine: false,
};

/** Chave do fluxo, ou `__TODAS__` (todas as áreas, só lista). */
const pipelineKey = z
  .string()
  .regex(/^[A-Za-z0-9_]{1,80}$/)
  .nullable();

export const actionBoardPreferencesPatchSchema = z
  .object({
    view: z.enum(ACTION_BOARD_VIEWS),
    sort: z.enum(ACTION_SORTS),
    pipelineKey,
    mine: z.boolean(),
  })
  .partial()
  .strict()
  .refine((patch) => Object.keys(patch).length > 0, "Nada para salvar");

export type ActionBoardPreferencesPatch = z.infer<
  typeof actionBoardPreferencesPatchSchema
>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** Lê a preferência do escritório; JSON ausente ou quebrado = padrão. */
export function readActionBoardPreferences(
  raw: unknown,
  tenantId: string,
): ActionBoardPreferences {
  const board = isRecord(raw) ? raw.actionsBoard : undefined;
  const stored = isRecord(board) ? board[tenantId] : undefined;
  if (!isRecord(stored)) return { ...DEFAULT_ACTION_BOARD_PREFERENCES };
  const next = { ...DEFAULT_ACTION_BOARD_PREFERENCES };
  const view = z.enum(ACTION_BOARD_VIEWS).safeParse(stored.view);
  if (view.success) next.view = view.data;
  const sort = z.enum(ACTION_SORTS).safeParse(stored.sort);
  if (sort.success) next.sort = sort.data;
  const key = pipelineKey.safeParse(stored.pipelineKey);
  if (key.success) next.pipelineKey = key.data;
  if (typeof stored.mine === "boolean") next.mine = stored.mine;
  return next;
}
