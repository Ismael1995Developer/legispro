"use client";

import { useCallback, type Dispatch, type SetStateAction } from "react";
import { notifyDataChanged } from "@/lib/painel-events";
import { saoPauloDateKey } from "@/lib/datas";
import type {
  LegalActionDTO,
  LegalActionListResult,
  LegalActionStageDTO,
} from "@/lib/acoes/types";
import { shiftStageCount } from "./use-move-action";

/**
 * Grava o prazo da ação a partir do card. Otimista (a tela responde na hora);
 * o servidor confere permissão e escopo no mesmo PATCH do formulário da ação,
 * que também atualiza o compromisso na Agenda. Recusou: a data volta.
 */
export function useUpdateDue({
  setData,
  onError,
}: {
  setData: Dispatch<SetStateAction<LegalActionListResult | null>>;
  onError: (message: string | null) => void;
}) {
  return useCallback(
    async (
      action: LegalActionDTO,
      dateKey: string | null,
    ): Promise<boolean> => {
      onError(null);
      const replace = (dueDate: string | null, isLate: boolean) =>
        setData((current) =>
          current
            ? {
                ...current,
                actions: current.actions.map((item) =>
                  item.id === action.id ? { ...item, dueDate, isLate } : item,
                ),
              }
            : current,
        );
      replace(
        dateKey ? `${dateKey}T15:00:00.000Z` : null,
        dateKey !== null && dateKey < saoPauloDateKey(),
      );
      try {
        const response = await fetch(`/api/painel/acoes/${action.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dueDate: dateKey }),
        });
        if (!response.ok) {
          let message = "Não foi possível alterar o prazo";
          try {
            const body = await response.json();
            if (typeof body?.error === "string") message = body.error;
          } catch {
            /* mantém a mensagem padrão */
          }
          throw new Error(message);
        }
        const result = (await response.json()) as { action: LegalActionDTO };
        notifyDataChanged("acoes:prazo");
        setData((current) =>
          current
            ? {
                ...current,
                actions: current.actions.map((item) =>
                  item.id === action.id ? result.action : item,
                ),
              }
            : current,
        );
        return true;
      } catch (cause) {
        replace(action.dueDate, action.isLate);
        onError(
          cause instanceof Error ? cause.message : "Falha ao alterar o prazo",
        );
        return false;
      }
    },
    [onError, setData],
  );
}

async function errorText(response: Response, fallback: string) {
  try {
    const body = await response.json();
    return typeof body?.error === "string" ? body.error : fallback;
  } catch {
    return fallback;
  }
}

/**
 * "Prazo cumprido": a ação avança para `next`, o prazo sai do card e a
 * Agenda registra o compromisso como concluído — tudo numa transação no
 * servidor. O card muda de coluna na hora e volta se o servidor recusar.
 * Devolve o que o "Desfazer" precisa (etapa e prazo anteriores).
 */
export function useFulfillDue({
  setData,
  onError,
  onReload,
}: {
  setData: Dispatch<SetStateAction<LegalActionListResult | null>>;
  onError: (message: string | null) => void;
  onReload: () => void;
}) {
  return useCallback(
    async (
      action: LegalActionDTO,
      next: LegalActionStageDTO,
    ): Promise<{ previousStageId: number; previousDueDate: string } | null> => {
      onError(null);
      const from = action.stage;
      const place = (
        stage: LegalActionStageDTO,
        dueDate: string | null,
        isLate: boolean,
        fromId: number,
      ) =>
        setData((current) =>
          current
            ? {
                ...current,
                stageCounts: shiftStageCount(
                  current.stageCounts,
                  fromId,
                  stage.id,
                ),
                actions: current.actions.map((item) =>
                  item.id === action.id
                    ? { ...item, stage, dueDate, isLate }
                    : item,
                ),
              }
            : current,
        );
      place(next, null, false, from.id);
      try {
        const response = await fetch(
          `/api/painel/acoes/${action.id}/cumprir-prazo`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fromStageId: from.id }),
          },
        );
        if (!response.ok) {
          if (response.status === 409) onReload();
          throw new Error(
            await errorText(response, "Não foi possível cumprir o prazo"),
          );
        }
        const result = (await response.json()) as {
          action: LegalActionDTO;
          previousStageId: number;
          previousDueDate: string;
        };
        notifyDataChanged("acoes:prazo");
        setData((current) =>
          current
            ? {
                ...current,
                actions: current.actions.map((item) =>
                  item.id === action.id ? result.action : item,
                ),
              }
            : current,
        );
        return {
          previousStageId: result.previousStageId,
          previousDueDate: result.previousDueDate,
        };
      } catch (cause) {
        place(from, action.dueDate, action.isLate, next.id);
        onError(
          cause instanceof Error ? cause.message : "Falha ao cumprir o prazo",
        );
        return null;
      }
    },
    [onError, onReload, setData],
  );
}
