/**
 * Etapa seguinte quando o prazo é cumprido. Sem dependência de servidor: o
 * card usa para mostrar "Avança para …" antes do clique, e o servidor usa a
 * MESMA regra para decidir (ver `fulfill-due.ts`).
 */
export interface StageForFulfillment {
  id: number;
  key: string;
  sortOrder: number;
  active: boolean;
}

/**
 * Próxima etapa na ordem do fluxo, pulando as inativas e a CANCELADA:
 * cumprir prazo nunca cancela nada. Da última etapa de trabalho vai para
 * a CONCLUIDA. Já encerrada ou sem próxima: `null`.
 */
export function nextStageForFulfillment<T extends StageForFulfillment>(
  stages: readonly T[],
  currentStageId: number,
): T | null {
  const ordered = [...stages].sort((a, b) => a.sortOrder - b.sortOrder);
  const index = ordered.findIndex((stage) => stage.id === currentStageId);
  if (index < 0) return null;
  const current = ordered[index];
  if (current.key === "CONCLUIDA" || current.key === "CANCELADA") return null;
  return (
    ordered
      .slice(index + 1)
      .find((stage) => stage.active && stage.key !== "CANCELADA") ?? null
  );
}
