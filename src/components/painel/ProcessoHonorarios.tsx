"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { BrDateInput } from "@/components/ui/BrDateInput";
import { Select } from "@/components/ui/Select";
import {
  FEE_KINDS,
  type FeeConfigurationDTO,
  type FeeKind,
} from "@/lib/processos/fee-types";
import {
  emptyFeeExtra,
  extraFeePayload,
  feeKindLabel,
  feeSummary,
  isExtraKind,
} from "@/lib/processos/fee-form";
import HonorarioModalidadeCampos from "./HonorarioModalidadeCampos";

const FREQUENCY_LABELS: Record<string, string> = {
  semanal: "Semanal",
  quinzenal: "Quinzenal",
  mensal: "Mensal",
  bimestral: "Bimestral",
  trimestral: "Trimestral",
  semestral: "Semestral",
  anual: "Anual",
  personalizada: "Personalizada",
};

const inputClass =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

export default function ProcessoHonorarios({
  processId,
  clientId,
}: {
  processId: number;
  clientId: number;
}) {
  const [fees, setFees] = useState<FeeConfigurationDTO[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<FeeKind>("percentual");
  // 30% já pré-selecionado — divisão mais comum na prática do escritório.
  const [percentage, setPercentage] = useState("30");
  const [fixedAmount, setFixedAmount] = useState(0);
  const [fixedPlan, setFixedPlan] = useState("avista");
  const [recurringAmount, setRecurringAmount] = useState(0);
  const [recurringFrequency, setRecurringFrequency] = useState("mensal");
  const [recurringStartDate, setRecurringStartDate] = useState("");
  const [extra, setExtra] = useState(emptyFeeExtra);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function load() {
    fetch(`/api/painel/processos/${processId}/honorarios`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setFees(d?.fees ?? []))
      .catch(() => setFees([]));
  }

  useEffect(load, [processId]);

  async function add() {
    setBusy(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        kind,
        notes: notes || undefined,
      };
      if (kind === "percentual") payload.percentage = percentage;
      if (kind === "fixo") {
        payload.fixedAmount = fixedAmount;
        payload.fixedPaymentPlan = fixedPlan;
      }
      if (kind === "recorrente") {
        payload.recurringAmount = recurringAmount;
        payload.recurringFrequency = recurringFrequency;
        payload.recurringStartDate = recurringStartDate;
      }
      if (isExtraKind(kind))
        Object.assign(payload, extraFeePayload(kind, extra));
      const res = await fetch(`/api/painel/processos/${processId}/honorarios`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Não foi possível salvar");
      setAdding(false);
      setNotes("");
      setExtra(emptyFeeExtra());
      load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao salvar");
    } finally {
      setBusy(false);
    }
  }

  async function remove(fee: FeeConfigurationDTO) {
    if (!confirm("Remover esta modalidade de honorários?")) return;
    const res = await fetch(
      `/api/painel/processos/${processId}/honorarios/${fee.id}`,
      { method: "DELETE" },
    );
    if (res.ok) setFees((list) => (list ?? []).filter((f) => f.id !== fee.id));
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-gray-900">Honorários</h2>
        <button
          onClick={() => setAdding((v) => !v)}
          className="inline-flex items-center gap-1 text-sm text-primary-dark hover:underline"
        >
          <Plus className="h-4 w-4" /> Adicionar modalidade
        </button>
      </div>

      {adding && (
        <div className="mb-3 space-y-3 rounded-lg border border-gray-100 bg-gray-50 p-3">
          {error && <p className="text-xs text-danger">{error}</p>}
          <Select
            value={kind}
            onChange={(e) => setKind(e.target.value as FeeKind)}
            placeholder=""
          >
            {FEE_KINDS.map((k) => (
              <option key={k} value={k}>
                {feeKindLabel(k)}
              </option>
            ))}
          </Select>

          {isExtraKind(kind) && (
            <HonorarioModalidadeCampos
              kind={kind}
              value={extra}
              onChange={setExtra}
              allowClaimBase
            />
          )}

          {kind === "percentual" && (
            <label>
              <span className="mb-1 block text-xs text-gray-500">
                Percentual (0 a 100)
              </span>
              <input
                type="number"
                min={0}
                max={100}
                step={5}
                value={percentage}
                onChange={(e) => setPercentage(e.target.value)}
                className={inputClass}
              />
            </label>
          )}

          {kind === "fixo" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <CurrencyInput
                label="Valor fixo"
                value={fixedAmount}
                onChange={setFixedAmount}
              />
              <label>
                <span className="mb-1 block text-xs text-gray-500">
                  Forma de pagamento
                </span>
                <Select
                  value={fixedPlan}
                  onChange={(e) => setFixedPlan(e.target.value)}
                  placeholder=""
                >
                  <option value="avista">À vista</option>
                  <option value="parcelado">Parcelado</option>
                  <option value="com_entrada">Com entrada</option>
                </Select>
              </label>
            </div>
          )}

          {kind === "recorrente" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <CurrencyInput
                label="Valor da recorrência"
                value={recurringAmount}
                onChange={setRecurringAmount}
              />
              <label>
                <span className="mb-1 block text-xs text-gray-500">
                  Periodicidade
                </span>
                <Select
                  value={recurringFrequency}
                  onChange={(e) => setRecurringFrequency(e.target.value)}
                  placeholder=""
                >
                  {Object.entries(FREQUENCY_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </label>
              <label>
                <span className="mb-1 block text-xs text-gray-500">
                  Data inicial
                </span>
                <BrDateInput
                  value={recurringStartDate}
                  onChange={setRecurringStartDate}
                  className={inputClass}
                  withCalendar
                />
              </label>
            </div>
          )}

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

          <button
            onClick={add}
            disabled={busy}
            className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Salvar
          </button>
        </div>
      )}

      {fees === null ? (
        <div className="flex items-center gap-2 py-4 text-sm text-gray-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
        </div>
      ) : fees.length === 0 ? (
        <p className="text-sm text-gray-400">
          Sem honorários cadastrados para este processo.
        </p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {fees.map((fee) => (
            <li key={fee.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-gray-800">
                  {feeKindLabel(fee.kind)}
                </p>
                <p className="text-xs text-gray-500">{feeSummary(fee)}</p>
                {fee.notes && (
                  <p className="text-xs text-gray-400">{fee.notes}</p>
                )}
              </div>
              {fee.kind === "fixo" && (
                <Link
                  href={`/painel/acordos/novo?clienteId=${clientId}`}
                  className="shrink-0 text-xs font-medium text-brand-primary hover:underline"
                >
                  Gerar acordo e lançamentos financeiros
                </Link>
              )}
              <button
                onClick={() => remove(fee)}
                title="Remover"
                className="shrink-0 text-gray-300 hover:text-danger"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
