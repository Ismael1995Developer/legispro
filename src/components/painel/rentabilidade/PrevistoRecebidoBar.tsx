import { formatBRL } from "@/lib/financeiro/labels";

/** Comparação visual previsto x recebido (Épico 13) — usada para honorários
 * e sucumbência. */
export function PrevistoRecebidoBar({
  label,
  previsto,
  recebido,
  percentual,
  colorClass,
}: {
  label: string;
  previsto: number;
  recebido: number;
  percentual: number | null;
  colorClass: string;
}) {
  const pendente = Math.max(0, previsto - recebido);
  const width =
    percentual === null ? 0 : Math.min(100, Math.max(0, percentual));

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-900">{label}</h3>
        <span className="text-xs font-medium text-gray-500">
          {percentual === null
            ? "Sem dados suficientes"
            : `${percentual.toFixed(0)}% recebido`}
        </span>
      </div>
      <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
        <div
          className={`h-full rounded-full ${colorClass}`}
          style={{ width: `${width}%` }}
        />
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
        <div>
          <p className="text-gray-400">Previsto</p>
          <p className="font-medium text-gray-900">{formatBRL(previsto)}</p>
        </div>
        <div>
          <p className="text-gray-400">Recebido</p>
          <p className="font-medium text-emerald-700">{formatBRL(recebido)}</p>
        </div>
        <div>
          <p className="text-gray-400">Pendente</p>
          <p className="font-medium text-amber-700">{formatBRL(pendente)}</p>
        </div>
      </div>
    </div>
  );
}
