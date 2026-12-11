"use client";

import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { Select } from "@/components/ui/Select";
import type { FeeExtraState } from "@/lib/processos/fee-form";
import {
  SUCCESS_BASES,
  SUCCESS_BASE_LABELS,
  type FeeKind,
  type SuccessBase,
} from "@/lib/processos/fee-types";

const inputClass =
  "min-h-11 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

/** Campos das modalidades hora, etapa, êxito e mista + "condicionado". */
export default function HonorarioModalidadeCampos({
  kind,
  value,
  onChange,
  allowClaimBase,
}: {
  kind: FeeKind;
  value: FeeExtraState;
  onChange: (next: FeeExtraState) => void;
  /** "Valor da causa" só faz sentido com processo vinculado. */
  allowClaimBase: boolean;
}) {
  const set = <K extends keyof FeeExtraState>(key: K, v: FeeExtraState[K]) =>
    onChange({ ...value, [key]: v });

  const percentField = (label: string) => (
    <label>
      <span className="mb-1 block text-xs text-gray-500">{label}</span>
      <input
        type="number"
        min={0}
        max={100}
        step={1}
        inputMode="decimal"
        value={value.percentage}
        onChange={(e) => set("percentage", e.target.value)}
        className={inputClass}
      />
    </label>
  );

  return (
    <div className="space-y-3">
      {kind === "hora" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <CurrencyInput
            label="Valor da hora"
            value={value.hourlyRate}
            onChange={(v) => set("hourlyRate", v)}
          />
          <label>
            <span className="mb-1 block text-xs text-gray-500">
              Horas estimadas (opcional)
            </span>
            <input
              type="number"
              min={0}
              step={0.5}
              inputMode="decimal"
              value={value.estimatedHours}
              onChange={(e) => set("estimatedHours", e.target.value)}
              className={inputClass}
            />
          </label>
        </div>
      )}

      {kind === "etapa" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label>
            <span className="mb-1 block text-xs text-gray-500">Etapa</span>
            <input
              value={value.stageLabel}
              maxLength={200}
              placeholder="Ex.: sentença de 1º grau"
              onChange={(e) => set("stageLabel", e.target.value)}
              className={inputClass}
            />
          </label>
          <CurrencyInput
            label="Valor da etapa"
            value={value.fixedAmount}
            onChange={(v) => set("fixedAmount", v)}
          />
        </div>
      )}

      {kind === "exito" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {percentField("Percentual de êxito")}
          <label>
            <span className="mb-1 block text-xs text-gray-500">
              Base do êxito
            </span>
            <Select
              value={value.successBase}
              onChange={(e) =>
                set("successBase", e.target.value as SuccessBase | "")
              }
              placeholder="Escolha a base"
            >
              {SUCCESS_BASES.filter((b) => allowClaimBase || b !== "causa").map(
                (b) => (
                  <option key={b} value={b}>
                    {SUCCESS_BASE_LABELS[b]}
                  </option>
                ),
              )}
            </Select>
          </label>
          {value.successBase && value.successBase !== "causa" && (
            <CurrencyInput
              label="Valor da base"
              value={value.successBaseAmount}
              onChange={(v) => set("successBaseAmount", v)}
            />
          )}
        </div>
      )}

      {kind === "mista" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <CurrencyInput
            label="Parte fixa"
            value={value.fixedAmount}
            onChange={(v) => set("fixedAmount", v)}
          />
          {percentField("Percentual sobre a causa")}
        </div>
      )}

      <label className="flex min-h-11 items-center gap-2 text-sm text-gray-700">
        <input
          type="checkbox"
          checked={value.isContingent}
          onChange={(e) => set("isContingent", e.target.checked)}
          className="h-5 w-5"
        />
        Condicionado ao resultado (fica fora da receita prevista)
      </label>
    </div>
  );
}
