"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { Select } from "@/components/ui/Select";
import type { FeeConfigurationDTO, FeeKind } from "@/lib/processos/fee-types";
import {
  emptyFeeExtra,
  extraFeePayload,
  feeKindLabel,
  feeSummary,
  isExtraKind,
} from "@/lib/processos/fee-form";
import HonorarioModalidadeCampos from "./HonorarioModalidadeCampos";

/** Sem processo: percentual sobre a causa e recorrente ficam no processo. */
const CLIENT_FEE_KINDS = [
  "fixo",
  "hora",
  "etapa",
  "exito",
  "mista",
] as const satisfies readonly FeeKind[];

const inputClass =
  "min-h-11 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

/** Honorários independentes do cliente (consultivo, avulso, sem processo).
 * São estimativas: o valor cobrado nasce de acordo/lançamento. */
export default function ClienteHonorarios({
  clienteId,
}: {
  clienteId: number;
}) {
  const [fees, setFees] = useState<FeeConfigurationDTO[] | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<FeeKind>("fixo");
  const [fixedAmount, setFixedAmount] = useState(0);
  const [extra, setExtra] = useState(emptyFeeExtra);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch(`/api/painel/financeiro/honorarios?clientId=${clienteId}`)
      .then((r) => {
        if (r.status === 403) setForbidden(true);
        return r.ok ? r.json() : null;
      })
      .then((d) => setFees(d?.fees ?? []))
      .catch(() => setFees([]));
  }, [clienteId]);

  useEffect(load, [load]);

  async function add() {
    setBusy(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        clientId: clienteId,
        kind,
        notes: notes.trim() || undefined,
      };
      if (kind === "fixo") {
        payload.fixedAmount = fixedAmount > 0 ? fixedAmount : undefined;
        payload.isContingent = extra.isContingent;
      }
      if (isExtraKind(kind))
        Object.assign(payload, extraFeePayload(kind, extra));
      const res = await fetch("/api/painel/financeiro/honorarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Não foi possível salvar");
      setAdding(false);
      setNotes("");
      setFixedAmount(0);
      setExtra(emptyFeeExtra());
      load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao salvar");
    } finally {
      setBusy(false);
    }
  }

  async function remove(fee: FeeConfigurationDTO) {
    if (!confirm("Remover este honorário?")) return;
    const res = await fetch(`/api/painel/financeiro/honorarios/${fee.id}`, {
      method: "DELETE",
    });
    if (res.ok) setFees((list) => (list ?? []).filter((f) => f.id !== fee.id));
  }

  if (forbidden) return null;

  return (
    <section
      className="rounded-xl border border-gray-200 bg-white p-4"
      aria-labelledby="cliente-honorarios"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2
          id="cliente-honorarios"
          className="text-sm font-semibold text-gray-900"
        >
          Honorários independentes
        </h2>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          aria-expanded={adding}
          className="inline-flex min-h-11 items-center gap-1 px-2 text-sm text-primary-dark hover:underline"
        >
          <Plus className="h-4 w-4" aria-hidden /> Adicionar honorário
        </button>
      </div>

      {adding && (
        <div className="mb-3 space-y-3 rounded-lg border border-gray-100 bg-gray-50 p-3">
          {error && (
            <p role="alert" className="text-xs text-danger">
              {error}
            </p>
          )}
          <label className="block">
            <span className="mb-1 block text-xs text-gray-500">Modalidade</span>
            <Select
              value={kind}
              onChange={(e) => setKind(e.target.value as FeeKind)}
              placeholder=""
            >
              {CLIENT_FEE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {feeKindLabel(k)}
                </option>
              ))}
            </Select>
          </label>

          {kind === "fixo" && (
            <CurrencyInput
              label="Valor fixo"
              value={fixedAmount}
              onChange={setFixedAmount}
            />
          )}
          <HonorarioModalidadeCampos
            kind={kind}
            value={extra}
            onChange={setExtra}
            allowClaimBase={false}
          />

          <label className="block">
            <span className="mb-1 block text-xs text-gray-500">
              Observações
            </span>
            <input
              value={notes}
              maxLength={2000}
              onChange={(e) => setNotes(e.target.value)}
              className={inputClass}
            />
          </label>

          <button
            type="button"
            onClick={add}
            disabled={busy}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{" "}
            Salvar
          </button>
        </div>
      )}

      {fees === null ? (
        <div className="flex items-center gap-2 py-4 text-sm text-gray-400">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Carregando…
        </div>
      ) : fees.length === 0 ? (
        <p className="text-sm text-gray-400">
          Sem honorários independentes para este cliente.
        </p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {fees.map((fee) => (
            <li key={fee.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-gray-800">
                  {feeKindLabel(fee.kind)}
                  {fee.processId ? " · vinculado a processo" : ""}
                </p>
                <p className="text-xs text-gray-500">{feeSummary(fee)}</p>
                {fee.notes && (
                  <p className="text-xs text-gray-400">{fee.notes}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => remove(fee)}
                aria-label={`Remover honorário ${feeKindLabel(fee.kind)}`}
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center text-gray-300 hover:text-danger"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
