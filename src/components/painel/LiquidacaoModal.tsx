"use client";

/**
 * Liquidação de um lançamento: registra pagamento (total ou parcial),
 * abatimento (desconto, perda, ajuste) ou acréscimo (juros, multa...) e
 * estorna com motivo. Substitui os `window.prompt` da baixa rápida.
 *
 * A mesma `requestKey` acompanha a tentativa até dar certo: duplo clique ou
 * reenvio depois de queda de rede devolvem a MESMA liquidação.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { BrDateInput } from "@/components/ui/BrDateInput";
import { Button } from "@/components/ui/button";
import { formatDateBR, saoPauloDateKey } from "@/lib/datas";
import { settleActionLabel } from "@/lib/financeiro/entry-presentation";
import { formatBRL, PAYMENT_METHOD_LABELS } from "@/lib/financeiro/labels";
import { PAYMENT_METHODS, type EntryDTO } from "@/lib/financeiro/types";
import {
  COMPANION_KINDS,
  REDUCING_KINDS,
  SETTLEMENT_KINDS,
  SETTLEMENT_KIND_LABELS,
  type SettlementKind,
} from "@/lib/financeiro/settlement-rules";
import type { SettlementDTO } from "@/lib/financeiro/settlement";
import { newRequestKey } from "@/lib/request-key";

/** Tipos oferecidos para o título no estado atual. */
export function availableKinds(
  e: Pick<EntryDTO, "remainingAmount" | "agreementInstallmentId">,
): SettlementKind[] {
  return SETTLEMENT_KINDS.filter((kind) => {
    if (COMPANION_KINDS.includes(kind)) return true;
    if (e.remainingAmount <= 0) return false;
    if (REDUCING_KINDS.includes(kind) && e.agreementInstallmentId) return false;
    return true;
  });
}

const KIND_HINT: Partial<Record<SettlementKind, string>> = {
  desconto: "Reduz o valor devido; o valor original fica registrado.",
  perda: "Reduz o valor devido: a diferença não será recebida.",
  ajuste_autorizado: "Reduz o valor devido por acordo com o cliente.",
  juros: "Gera um lançamento separado de receita financeira (não é honorário).",
  multa: "Gera um lançamento separado de receita financeira (não é honorário).",
  correcao: "Gera um lançamento separado de receita financeira.",
  adiantamento: "Gera um lançamento separado de honorário recebido.",
  outro_ajuste: "Gera um lançamento separado de outras receitas.",
};

const fieldClass =
  "min-h-11 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm";

export default function LiquidacaoModal({
  entry,
  onClose,
  onChanged,
  onRecorded,
  onUndoLegacy,
}: {
  entry: EntryDTO | null;
  onClose: () => void;
  /** Recarrega a lista depois de gravar (o modal continua aberto). */
  onChanged: (updated: EntryDTO) => void;
  /** Registro confirmado pelo servidor. Quem recebe decide fechar e avisar;
   * sem ele, o modal continua aberto e avisa aqui mesmo. */
  onRecorded?: (updated: EntryDTO, kind: SettlementKind) => void;
  /** Baixa antiga sem histórico: desfaz pelo fluxo antigo. */
  onUndoLegacy: (e: EntryDTO) => void;
}) {
  const [current, setCurrent] = useState<EntryDTO | null>(entry);
  const [history, setHistory] = useState<SettlementDTO[] | null>(null);
  const [kind, setKind] = useState<SettlementKind>("pagamento");
  const [amount, setAmount] = useState(0);
  const [settledAt, setSettledAt] = useState(saoPauloDateKey());
  const [paymentMethod, setPaymentMethod] = useState("");
  const [receiptReference, setReceiptReference] = useState("");
  const [requestKey, setRequestKey] = useState(newRequestKey);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // O estado só trava o botão no próximo render; a ref trava na hora.
  const savingRef = useRef(false);
  const [reversing, setReversing] = useState<number | null>(null);
  const [reason, setReason] = useState("");

  const loadHistory = useCallback(async (id: number) => {
    const res = await fetch(`/api/painel/financeiro/${id}/liquidacoes`);
    if (res.ok)
      setHistory(
        ((await res.json()) as { settlements: SettlementDTO[] }).settlements,
      );
    else setHistory([]);
  }, []);

  const resetForm = useCallback((e: EntryDTO) => {
    const kinds = availableKinds(e);
    const first = kinds.includes("pagamento")
      ? "pagamento"
      : (kinds[0] ?? "juros");
    setKind(first);
    setAmount(first === "pagamento" ? e.remainingAmount : 0);
    setReceiptReference("");
    setError(null);
    setRequestKey(newRequestKey());
  }, []);

  useEffect(() => {
    setCurrent(entry);
    setHistory(null);
    setReversing(null);
    setReason("");
    setDone(null);
    if (entry) {
      resetForm(entry);
      setSettledAt(saoPauloDateKey());
      setPaymentMethod(entry.paymentMethod ?? "");
      void loadHistory(entry.id);
    }
  }, [entry, loadHistory, resetForm]);

  const kinds = useMemo(
    () => (current ? availableKinds(current) : []),
    [current],
  );

  if (!entry || !current) return null;

  const hasHistory = (history?.length ?? 0) > 0;
  const legacyPaid = history !== null && !hasHistory && current.paidAt !== null;
  const paid = current.paidAmount ?? (current.paidAt ? current.amount : 0);

  const submit = async () => {
    if (savingRef.current) return;
    setDone(null);
    if (amount <= 0) {
      setError("Informe um valor maior que zero.");
      return;
    }
    if (!settledAt) {
      setError("Informe a data no formato DD/MM/AAAA.");
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/painel/financeiro/${current.id}/liquidacoes`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            kind,
            amount,
            settledAt,
            paymentMethod: paymentMethod || undefined,
            receiptReference: receiptReference || undefined,
            requestKey,
          }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        entry?: EntryDTO;
        error?: string;
      };
      if (!res.ok || !data.entry) {
        setError(data.error ?? "Não foi possível registrar. Tente de novo.");
        return;
      }
      onChanged(data.entry);
      if (onRecorded) {
        onRecorded(data.entry, kind);
        return;
      }
      setCurrent(data.entry);
      resetForm(data.entry);
      setDone("Registro salvo.");
      await loadHistory(data.entry.id);
    } catch {
      setError("Sem conexão. Tente de novo: o registro não será duplicado.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const reverse = async (settlementId: number) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setDone(null);
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/painel/financeiro/liquidacoes/${settlementId}/estorno`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ reason }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        entry?: EntryDTO;
        error?: string;
      };
      if (!res.ok || !data.entry) {
        setError(data.error ?? "Não foi possível estornar.");
        return;
      }
      setReversing(null);
      setReason("");
      setCurrent(data.entry);
      resetForm(data.entry);
      onChanged(data.entry);
      setDone("Estorno registrado.");
      await loadHistory(data.entry.id);
    } catch {
      setError("Sem conexão. Confira o histórico antes de tentar de novo.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const noun = current.type === "receita" ? "recebimento" : "pagamento";
  const summary = [
    current.description,
    `Vencimento: ${formatDateBR(current.dueDate)}`,
    current.originalAmount !== null
      ? `Valor original: ${formatBRL(current.originalAmount)}`
      : null,
    `Valor devido: ${formatBRL(current.amount)}`,
    paid > 0
      ? `${current.type === "receita" ? "Recebido" : "Pago"}: ${formatBRL(paid)}`
      : null,
    `Saldo: ${formatBRL(current.remainingAmount)}`,
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <ConfirmDialog
      isOpen
      onClose={onClose}
      onConfirm={submit}
      title={settleActionLabel(current) ?? "Histórico e estorno"}
      message={summary}
      confirmText={kind === "pagamento" ? `Confirmar ${noun}` : "Registrar"}
      cancelText="Fechar"
      variant="info"
      loading={saving}
      confirmDisabled={kinds.length === 0 || reversing !== null}
    >
      <div className="mt-4 space-y-4 text-left sm:w-96">
        {(hasHistory || current.paidAt !== null) && (
          <section aria-label="Histórico de liquidações">
            <h4 className="text-sm font-medium text-gray-800">Histórico</h4>
            {history === null ? (
              <p className="text-sm text-gray-500">Carregando…</p>
            ) : !hasHistory ? (
              <p className="text-sm text-gray-500">
                {legacyPaid
                  ? `Baixa registrada em ${formatDateBR(current.paidAt!)} (antes do histórico de liquidações).`
                  : "Nenhuma liquidação registrada."}
              </p>
            ) : (
              <ul className="divide-y divide-gray-100 text-sm">
                {history!.map((s) => (
                  <li key={s.id} className="py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={
                          s.reversedAt ? "text-gray-400 line-through" : ""
                        }
                      >
                        {formatDateBR(s.settledAt)} · {s.kindLabel} ·{" "}
                        {formatBRL(s.amount)}
                      </span>
                      {s.reversedAt ? (
                        <span className="text-xs text-gray-500">
                          Estornada
                          {s.reverseReason ? `: ${s.reverseReason}` : ""}
                        </span>
                      ) : reversing !== s.id ? (
                        <Button
                          type="button"
                          variant="outline"
                          className="min-h-11"
                          onClick={() => {
                            setReversing(s.id);
                            setReason("");
                          }}
                        >
                          Estornar
                        </Button>
                      ) : null}
                    </div>
                    {reversing === s.id && (
                      <div className="mt-2 space-y-2">
                        <label
                          className="block text-sm text-gray-700"
                          htmlFor={`motivo-${s.id}`}
                        >
                          Motivo do estorno
                        </label>
                        <input
                          id={`motivo-${s.id}`}
                          className={fieldClass}
                          value={reason}
                          maxLength={500}
                          onChange={(ev) => setReason(ev.target.value)}
                        />
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant="danger"
                            className="min-h-11"
                            disabled={reason.trim().length < 3 || saving}
                            onClick={() => reverse(s.id)}
                          >
                            Confirmar estorno
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            className="min-h-11"
                            onClick={() => setReversing(null)}
                          >
                            Voltar
                          </Button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {legacyPaid && (
              <Button
                type="button"
                variant="outline"
                className="mt-2 min-h-11"
                onClick={() => onUndoLegacy(current)}
              >
                Desfazer baixa
              </Button>
            )}
          </section>
        )}

        {kinds.length > 0 && reversing === null && (
          <section aria-label="Nova liquidação" className="space-y-3">
            <h4 className="text-sm font-medium text-gray-800">
              {current.remainingAmount > 0
                ? `Dados do ${noun}`
                : "Registrar acréscimo"}
            </h4>
            <p className="text-xs text-gray-600">
              Registra a baixa no LegisPro. Não faz transferência bancária.
            </p>
            <div>
              <label
                className="mb-1 block text-sm font-medium text-gray-700"
                htmlFor="liq-tipo"
              >
                Tipo
              </label>
              <select
                id="liq-tipo"
                className={fieldClass}
                value={kind}
                onChange={(ev) => {
                  const next = ev.target.value as SettlementKind;
                  setKind(next);
                  setAmount(next === "pagamento" ? current.remainingAmount : 0);
                }}
              >
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {SETTLEMENT_KIND_LABELS[k]}
                  </option>
                ))}
              </select>
              {KIND_HINT[kind] && (
                <p className="mt-1 text-xs text-gray-500">{KIND_HINT[kind]}</p>
              )}
            </div>
            <CurrencyInput
              id="liq-valor"
              label="Valor"
              required
              value={amount}
              onChange={setAmount}
              className="min-h-11"
            />
            <div>
              <label
                className="mb-1 block text-sm font-medium text-gray-700"
                htmlFor="liq-data"
              >
                Data
              </label>
              <BrDateInput
                id="liq-data"
                value={settledAt}
                onChange={setSettledAt}
                className={fieldClass}
              />
            </div>
            <div>
              <label
                className="mb-1 block text-sm font-medium text-gray-700"
                htmlFor="liq-forma"
              >
                Forma de pagamento
              </label>
              <select
                id="liq-forma"
                className={fieldClass}
                value={paymentMethod}
                onChange={(ev) => setPaymentMethod(ev.target.value)}
              >
                <option value="">Não informada</option>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS[m] ?? m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                className="mb-1 block text-sm font-medium text-gray-700"
                htmlFor="liq-comprovante"
              >
                Comprovante (opcional)
              </label>
              <input
                id="liq-comprovante"
                className={fieldClass}
                maxLength={200}
                placeholder="Número, código do Pix ou nome do arquivo"
                value={receiptReference}
                onChange={(ev) => setReceiptReference(ev.target.value)}
              />
            </div>
          </section>
        )}

        <p role="status" className="text-sm text-emerald-700 empty:hidden">
          {done}
        </p>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
      </div>
    </ConfirmDialog>
  );
}
