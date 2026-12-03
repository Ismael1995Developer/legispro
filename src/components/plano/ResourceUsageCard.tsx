import type { ReactNode } from "react";
import type { LimitStatus } from "@/lib/modules/limits";
import { RESOURCE_COPY, headroomText } from "@/lib/modules/limits-view";
import PlanLimitIndicator from "./PlanLimitIndicator";

/** Cartão de um recurso do plano: nome, consumo × limite e a folga. */
export default function ResourceUsageCard({
  status,
  help,
}: {
  status: LimitStatus;
  /** Ícone de ajuda do Guia Inteligente, já montado pela tela. */
  help?: ReactNode;
}) {
  const copy = RESOURCE_COPY[status.resource];
  return (
    <article
      className="flex h-full flex-col rounded-xl border border-gray-200 bg-white p-4"
      data-resource={status.resource}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-semibold text-gray-900">{copy.label}</h3>
        {help}
      </div>
      <div className="mt-3">
        <PlanLimitIndicator status={status} label={copy.label} />
      </div>
      <p className="mt-3 text-sm text-gray-700">{headroomText(status)}</p>
      <p className="mt-auto pt-2 text-xs text-gray-600">{copy.hint}</p>
    </article>
  );
}
