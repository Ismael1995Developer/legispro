import Link from "next/link";
import { AlertTriangle } from "lucide-react";

function AttentionValue({ value, hot }: { value: number; hot: boolean }) {
  return (
    <p
      className={`text-3xl font-bold ${hot ? "text-amber-700" : "text-gray-900"}`}
    >
      {value}
    </p>
  );
}

export default function AttentionStrip({
  prazosVencidos,
  prazosHoje,
  lembretesVencidos,
  prazosVencidosHref,
  prazosHojeHref,
  lembretesHref,
}: {
  prazosVencidos: number;
  prazosHoje: number;
  lembretesVencidos: number;
  prazosVencidosHref: string;
  prazosHojeHref: string;
  lembretesHref: string;
}) {
  const urgent = prazosVencidos + prazosHoje + lembretesVencidos > 0;
  return (
    <section className="dash-card rounded-xl border border-gray-200 bg-white p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
        <AlertTriangle
          className={`h-4 w-4 ${urgent ? "text-amber-700" : "text-gray-400"}`}
          aria-hidden
        />
        Sua atenção é necessária
      </h2>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Link
          href={prazosVencidosHref}
          className="min-h-11 rounded-lg p-2 hover:bg-gray-50"
        >
          <p className="text-xs text-gray-500">Prazos vencidos</p>
          <AttentionValue value={prazosVencidos} hot={prazosVencidos > 0} />
        </Link>
        <Link
          href={prazosHojeHref}
          className="min-h-11 rounded-lg p-2 hover:bg-gray-50"
        >
          <p className="text-xs text-gray-500">Prazos hoje</p>
          <AttentionValue value={prazosHoje} hot={prazosHoje > 0} />
        </Link>
        <Link
          href={lembretesHref}
          className="min-h-11 rounded-lg p-2 hover:bg-gray-50"
        >
          <p className="text-xs text-gray-500">Lembretes vencidos</p>
          <AttentionValue
            value={lembretesVencidos}
            hot={lembretesVencidos > 0}
          />
        </Link>
      </div>
    </section>
  );
}
