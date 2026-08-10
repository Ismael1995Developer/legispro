"use client";

import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { Select } from "@/components/ui/Select";
import { formatBRL } from "@/lib/financeiro/labels";
import type { SuccumbencyFeeDTO } from "@/lib/processos/fee-types";

const BASE_LABELS: Record<string, string> = {
  valor_causa: "Valor da causa",
  valor_condenacao: "Valor da condenação",
  valor_acordo: "Valor do(s) acordo(s)",
  manual: "Valor informado manualmente",
};

const STATUS_LABELS: Record<string, string> = {
  nao_definido: "Não definido",
  estimado: "Estimado",
  deferido: "Deferido",
  em_cobranca: "Em cobrança",
  recebido: "Recebido",
  cancelado: "Cancelado ou não devido",
};

const inputClass =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

export default function ProcessoSucumbencia({
  processId,
}: {
  processId: number;
}) {
  const [loading, setLoading] = useState(true);
  const [hasProvision, setHasProvision] = useState(false);
  const [type, setType] = useState<"fixo" | "percentual">("percentual");
  const [fixedAmount, setFixedAmount] = useState(0);
  const [percentage, setPercentage] = useState("10");
  const [baseType, setBaseType] = useState("valor_causa");
  const [manualBaseAmount, setManualBaseAmount] = useState(0);
  const [definedAmount, setDefinedAmount] = useState(0);
  const [status, setStatus] = useState("nao_definido");
  const [notes, setNotes] = useState("");
  const [resolvedBase, setResolvedBase] = useState(0);
  const [estimated, setEstimated] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function applyFee(fee: SuccumbencyFeeDTO | null) {
    // Sem registro ainda (processo novo): vem pré-selecionado com 10% —
    // divisão mais comum na prática do escritório, continua editável/
    // desmarcável. Um registro já salvo sempre respeita o valor gravado.
    setHasProvision(fee?.hasProvision ?? true);
    setType(fee?.type ?? "percentual");
    setFixedAmount(fee?.fixedAmount ?? 0);
    setPercentage(fee?.percentage != null ? String(fee.percentage) : "10");
    setBaseType(fee?.baseType ?? "valor_causa");
    setManualBaseAmount(fee?.manualBaseAmount ?? 0);
    setDefinedAmount(fee?.definedAmount ?? 0);
    setStatus(fee?.status ?? "nao_definido");
    setNotes(fee?.notes ?? "");
    setResolvedBase(fee?.resolvedBaseAmount ?? 0);
    setEstimated(fee?.estimatedAmount ?? null);
  }

  useEffect(() => {
    fetch(`/api/painel/processos/${processId}/sucumbencia`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => applyFee(d?.fee ?? null))
      .finally(() => setLoading(false));
  }, [processId]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const payload = {
        hasProvision,
        type: hasProvision ? type : undefined,
        fixedAmount: hasProvision && type === "fixo" ? fixedAmount : undefined,
        percentage:
          hasProvision && type === "percentual" ? percentage : undefined,
        baseType: hasProvision && type === "percentual" ? baseType : undefined,
        manualBaseAmount:
          hasProvision &&
          (baseType === "manual" || baseType === "valor_condenacao")
            ? manualBaseAmount
            : undefined,
        definedAmount: definedAmount || undefined,
        status,
        notes: notes || undefined,
      };
      const res = await fetch(
        `/api/painel/processos/${processId}/sucumbencia`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Não foi possível salvar");
      applyFee(data.fee);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao salvar");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-400">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando sucumbência…
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-gray-900">
        Honorários de sucumbência
      </h2>
      {error && <p className="text-xs text-danger">{error}</p>}

      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input
          type="checkbox"
          checked={hasProvision}
          onChange={(e) => setHasProvision(e.target.checked)}
          className="rounded border-gray-300 text-brand-primary focus:ring-brand-primary/30"
        />
        Existe previsão de sucumbência
      </label>

      {hasProvision && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label>
              <span className="mb-1 block text-xs text-gray-500">Tipo</span>
              <Select
                value={type}
                onChange={(e) =>
                  setType(e.target.value as "fixo" | "percentual")
                }
                placeholder=""
              >
                <option value="percentual">Percentual</option>
                <option value="fixo">Valor fixo</option>
              </Select>
            </label>
            {type === "fixo" ? (
              <CurrencyInput
                label="Valor fixo"
                value={fixedAmount}
                onChange={setFixedAmount}
              />
            ) : (
              <label>
                <span className="mb-1 block text-xs text-gray-500">
                  Percentual (0 a 100)
                </span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={percentage}
                  onChange={(e) => setPercentage(e.target.value)}
                  className={inputClass}
                />
              </label>
            )}
          </div>

          {type === "percentual" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label>
                <span className="mb-1 block text-xs text-gray-500">
                  Base de cálculo
                </span>
                <Select
                  value={baseType}
                  onChange={(e) => setBaseType(e.target.value)}
                  placeholder=""
                >
                  {Object.entries(BASE_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </label>
              {(baseType === "manual" || baseType === "valor_condenacao") && (
                <CurrencyInput
                  label="Valor da base"
                  value={manualBaseAmount}
                  onChange={setManualBaseAmount}
                />
              )}
            </div>
          )}

          <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
            Base resolvida: <strong>{formatBRL(resolvedBase)}</strong>
            {estimated != null && (
              <>
                {" "}
                — valor estimado: <strong>{formatBRL(estimated)}</strong>
              </>
            )}
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <CurrencyInput
              label="Valor efetivamente definido"
              value={definedAmount}
              onChange={setDefinedAmount}
            />
            <label>
              <span className="mb-1 block text-xs text-gray-500">Status</span>
              <Select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                placeholder=""
              >
                {Object.entries(STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </label>
          </div>

          <label>
            <span className="mb-1 block text-xs text-gray-500">
              Observações
            </span>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={inputClass}
            />
          </label>
        </div>
      )}

      <button
        onClick={save}
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-50"
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Save className="h-4 w-4" />
        )}
        Salvar
      </button>
    </div>
  );
}
