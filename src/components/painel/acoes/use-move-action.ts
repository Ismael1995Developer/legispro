"use client";

import { useCallback, type Dispatch, type SetStateAction } from "react";
import { notifyDataChanged } from "@/lib/painel-events";
import type {
  LegalActionDTO,
  LegalActionListResult,
  LegalActionStageDTO,
} from "@/lib/acoes/types";

async function errorMessage(response: Response, fallback: string) {
  try {
    const body = await response.json();
    return typeof body?.error === "string" ? body.error : fallback;
  } catch {
    return fallback;
  }
}

/** Contagem real por etapa depois de tirar 1 de `from` e pôr 1 em `to`. */
export function shiftStageCount(
  counts: Record<number, number> | undefined,
  from: number,
  to: number,
): Record<number, number> | undefined {
  if (!counts) return counts;
  return {
    ...counts,
    [from]: Math.max(0, (counts[from] ?? 0) - 1),
    [to]: (counts[to] ?? 0) + 1,
  };
}

/**
 * Mover ação de etapa — o mesmo caminho para arrastar, para o menu "Mover
 * para" do card e para o seletor da lista. Otimista só na ação movida; o
 * servidor confere permissão, escopo da ação e do processo, e conflito
 * (`fromStageId`), e a tela volta atrás se ele recusar.
 */
export function useMoveAction({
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
      stageId: number,
      stages: readonly LegalActionStageDTO[],
    ): Promise<boolean> => {
      const fromStage = action.stage;
      const stage = stages.find((item) => item.id === stageId);
      if (!stage || fromStage.id === stageId) return false;
      onError(null);
      const patch = (target: LegalActionStageDTO, from: number) =>
        setData((current) =>
          current
            ? {
                ...current,
                stageCounts: shiftStageCount(
                  current.stageCounts,
                  from,
                  target.id,
                ),
                actions: current.actions.map((item) =>
                  item.id === action.id ? { ...item, stage: target } : item,
                ),
              }
            : current,
        );
      patch(stage, fromStage.id);
      try {
        const response = await fetch(`/api/painel/acoes/${action.id}/mover`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stageId, fromStageId: fromStage.id }),
        });
        if (!response.ok) {
          const message = await errorMessage(
            response,
            "Não foi possível mover a ação",
          );
          if (response.status === 409) onReload();
          throw new Error(message);
        }
        const result = (await response.json()) as { action: LegalActionDTO };
        // Recarrega indicadores e contagens nesta e nas outras abas.
        notifyDataChanged("acoes:mover");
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
        patch(fromStage, stage.id);
        onError(
          cause instanceof Error ? cause.message : "Falha ao mover a ação",
        );
        return false;
      }
    },
    [onError, onReload, setData],
  );
}
