"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Select } from "@/components/ui/Select";
import { formatBRL } from "@/lib/financeiro/labels";
import { AREA_LABELS } from "@/lib/processos/labels";
import {
  BREAKDOWN_DIMENSION_LABELS,
  BREAKDOWN_DIMENSIONS,
  type Breakdown,
  type BreakdownDimension,
} from "@/lib/rentabilidade/allocation";
import type { NatureBucket } from "@/lib/financeiro/nature";
import { apiErrorMessage, formatPercentOrNA } from "./format";

const POOL_LABELS: Partial<Record<NatureBucket, string>> = {
  operating_expense: "Despesas operacionais",
  tax: "Impostos",
  pro_labore: "Pró-labore e encargos",
};

const rowLabel = (dimension: BreakdownDimension, label: string) =>
  dimension === "area" ? (AREA_LABELS[label] ?? label) : label;

export default function CortesTab({ query }: { query: string }) {
  const [dimension, setDimension] = useState<BreakdownDimension>("cliente");
  const [allocate, setAllocate] = useState(false);
  const [data, setData] = useState<Breakdown | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(
      `/api/painel/rentabilidade/cortes?${query}&dimensao=${dimension}&rateio=${allocate ? 1 : 0}`,
    )
      .then(async (r) => {
        if (!r.ok)
          throw new Error(
            await apiErrorMessage(r, "Não foi possível carregar os cortes."),
          );
        return r.json() as Promise<Breakdown>;
      })
      .then((d) => !cancelled && setData(d))
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [query, dimension, allocate]);

  const headers = [
    BREAKDOWN_DIMENSION_LABELS[dimension],
    "Receita própria",
    "Custos vinculados",
    "Margem direta",
    "Margem %",
    ...(allocate ? ["Rateio", "Após rateio"] : []),
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="w-56">
          <span className="mb-1 block text-xs text-gray-500">Ver por</span>
          <Select
            value={dimension}
            onChange={(e) => setDimension(e.target.value as BreakdownDimension)}
            placeholder=""
          >
            {BREAKDOWN_DIMENSIONS.map((d) => (
              <option key={d} value={d}>
                {BREAKDOWN_DIMENSION_LABELS[d]}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={allocate}
            onChange={(e) => setAllocate(e.target.checked)}
          />
          Mostrar resultado após rateio
        </label>
      </div>

      <p className="text-sm text-gray-600">
        Margem direta = receita própria do escritório (sem valor do cliente e
        sem a parte do parceiro) menos custos vinculados ao cliente ou ao
        processo. Distribuição de lucros, aportes e transferências não entram.
      </p>
      {allocate && data?.allocation && (
        <div className="rounded-lg border border-blue-100 bg-blue-50 p-3 text-sm text-blue-900">
          <p>
            Rateio proporcional à receita: as despesas sem vínculo do período (
            {formatBRL(data.allocation.pool)}) são divididas pela participação
            de cada linha na receita própria total do escritório (
            {formatBRL(data.allocation.basis)}). A receita sem vínculo também
            recebe sua parte. Nenhum custo é estimado.
          </p>
          {Object.keys(data.allocation.poolByBucket).length > 0 && (
            <p className="mt-1 text-xs">
              Composição:{" "}
              {Object.entries(data.allocation.poolByBucket)
                .map(
                  ([bucket, value]) =>
                    `${POOL_LABELS[bucket as NatureBucket] ?? bucket} ${formatBRL(value ?? 0)}`,
                )
                .join(" · ")}
            </p>
          )}
          {data.allocation.unallocated > 0 && (
            <p className="mt-1 text-xs">
              Sem receita no período: {formatBRL(data.allocation.unallocated)}{" "}
              ficaram sem rateio.
            </p>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                {headers.map((h) => (
                  <th key={h} scope="col" className="px-4 py-3">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={headers.length}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    <Loader2
                      className="mx-auto h-5 w-5 animate-spin"
                      aria-label="Carregando"
                    />
                  </td>
                </tr>
              ) : !data || data.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={headers.length}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    Nenhuma receita ou custo neste período.
                  </td>
                </tr>
              ) : (
                <>
                  {data.rows.map((row) => (
                    <tr key={row.key} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-medium">
                        {rowLabel(dimension, row.label)}
                      </td>
                      <td className="px-4 py-3 text-emerald-700">
                        {formatBRL(row.revenue)}
                      </td>
                      <td className="px-4 py-3">{formatBRL(row.directCost)}</td>
                      <td
                        className={`px-4 py-3 font-medium ${row.directMargin >= 0 ? "text-emerald-700" : "text-danger"}`}
                      >
                        {formatBRL(row.directMargin)}
                      </td>
                      <td className="px-4 py-3">
                        {formatPercentOrNA(row.directMarginPercent)}
                      </td>
                      {allocate && (
                        <>
                          <td className="px-4 py-3">
                            {formatBRL(row.allocated ?? 0)}
                          </td>
                          <td
                            className={`px-4 py-3 font-medium ${(row.resultAfterAllocation ?? 0) >= 0 ? "text-emerald-700" : "text-danger"}`}
                          >
                            {formatBRL(row.resultAfterAllocation ?? 0)}
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                  <tr className="bg-gray-50 font-semibold">
                    <td className="px-4 py-3">Total</td>
                    <td className="px-4 py-3">
                      {formatBRL(data.totals.revenue)}
                    </td>
                    <td className="px-4 py-3">
                      {formatBRL(data.totals.directCost)}
                    </td>
                    <td className="px-4 py-3">
                      {formatBRL(data.totals.directMargin)}
                    </td>
                    <td className="px-4 py-3" />
                    {allocate && (
                      <>
                        <td className="px-4 py-3">
                          {formatBRL(
                            data.rows.reduce(
                              (s, r) => s + (r.allocated ?? 0),
                              0,
                            ),
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {formatBRL(
                            data.rows.reduce(
                              (s, r) => s + (r.resultAfterAllocation ?? 0),
                              0,
                            ),
                          )}
                        </td>
                      </>
                    )}
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
