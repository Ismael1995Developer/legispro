import { Sparkles } from "lucide-react";
import { formatBRL } from "@/lib/financeiro/labels";
import type { QuarterlyEstimate } from "@/lib/dashboard/executive-repository";

/** Bloco de estimativa (Épico 04.4) — projeção simples e transparente
 * (média dos últimos 3 meses fechados), sempre rotulada como ESTIMATIVA.
 * Sem modelo preditivo: é uma média, não "IA prevendo o futuro". */
export default function QuarterlyEstimateCard({
  estimate,
}: {
  estimate: QuarterlyEstimate;
}) {
  return (
    <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/60 p-4">
      <div className="mb-3 flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-amber-700" />
        <h3 className="text-sm font-semibold text-amber-900">
          Estimativa para o próximo mês
        </h3>
        <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-900">
          Estimativa
        </span>
      </div>
      <p className="mb-3 text-xs text-amber-800">
        Projeção simples: média dos últimos {estimate.basedOnMonths} meses
        fechados. Não é uma previsão estatística avançada — apenas uma
        referência de tendência recente.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <p className="text-lg font-bold text-amber-900">
            {formatBRL(estimate.projecaoProximoMes.receita)}
          </p>
          <p className="text-xs text-amber-700">Receita estimada</p>
        </div>
        <div>
          <p className="text-lg font-bold text-amber-900">
            {estimate.projecaoProximoMes.novosClientes.toFixed(1)}
          </p>
          <p className="text-xs text-amber-700">Novos clientes estimados</p>
        </div>
        <div>
          <p className="text-lg font-bold text-amber-900">
            {estimate.projecaoProximoMes.contratosFechados.toFixed(1)}
          </p>
          <p className="text-xs text-amber-700">Contratos fechados estimados</p>
        </div>
      </div>
    </div>
  );
}
