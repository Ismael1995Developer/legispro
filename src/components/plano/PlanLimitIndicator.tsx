import type { LimitStatus } from "@/lib/modules/limits";
import {
  LEVEL_LABEL,
  usageLevel,
  usagePercent,
  usageText,
  type UsageLevel,
} from "@/lib/modules/limits-view";

const BAR: Record<UsageLevel, string> = {
  unlimited: "bg-gray-300",
  ok: "bg-emerald-600",
  warn: "bg-amber-500",
  full: "bg-red-600",
  over: "bg-red-700",
};

const BADGE: Record<UsageLevel, string> = {
  unlimited: "bg-gray-100 text-gray-800",
  ok: "bg-emerald-50 text-emerald-900",
  warn: "bg-amber-50 text-amber-900",
  full: "bg-red-50 text-red-900",
  over: "bg-red-50 text-red-900",
};

/**
 * Barra de consumo × limite de um recurso. O estado também sai em TEXTO
 * ("Perto do limite"), nunca só pela cor, e a barra tem semântica de medidor
 * para leitor de tela.
 */
export default function PlanLimitIndicator({
  status,
  label,
}: {
  status: LimitStatus;
  /** Nome do recurso para o leitor de tela. */
  label: string;
}) {
  const level = usageLevel(status);
  const percent = usagePercent(status);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-gray-900">
          {usageText(status)}
        </p>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[level]}`}
        >
          {LEVEL_LABEL[level]}
        </span>
      </div>
      {status.limit !== null ? (
        <div
          role="meter"
          aria-label={`${label}: ${usageText(status)}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="mt-2 h-2 w-full overflow-hidden rounded-full bg-gray-100"
        >
          <div
            className={`h-full rounded-full ${BAR[level]}`}
            style={{ width: `${percent}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}
