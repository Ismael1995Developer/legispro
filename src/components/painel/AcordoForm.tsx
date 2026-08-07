"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, RotateCcw, Save, Sparkles } from "lucide-react";
import { EntityCombobox, type ComboboxOption } from "./agenda/EntityCombobox";
import { fetchClientOptions, fetchProcessOptions } from "./agenda/pickers";
import { createAgreementSchema } from "@/lib/acordos/validation";
import { buildUniformInstallments } from "@/lib/acordos/status";
import { formatBRL } from "@/lib/financeiro/labels";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/Select";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { cn } from "@/lib/utils";

const inputClass =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

interface Row {
  key: string;
  dueDate: string;
  baseAmount: number;
  adjustmentAmount: number;
  discountAmount: number;
  customNote: string;
}

function buildRows(
  count: number,
  amount: number,
  firstDueDate: string,
  frequency: "weekly" | "fortnightly" | "monthly",
): Row[] {
  if (!count || !amount || !firstDueDate) return [];
  return buildUniformInstallments(count, amount, firstDueDate, frequency).map(
    (item, index) => ({
      key: `${Date.now()}-${index}`,
      dueDate: item.dueDate,
      baseAmount: item.baseAmount,
      adjustmentAmount: item.adjustmentAmount,
      discountAmount: item.discountAmount,
      customNote: "",
    }),
  );
}

export default function AcordoForm({
  initialClientId,
}: {
  initialClientId?: number;
}) {
  const router = useRouter();
  const [client, setClient] = useState<ComboboxOption | null>(null);
  const [noProcess, setNoProcess] = useState(false);
  const [linkedProcess, setLinkedProcess] = useState<ComboboxOption | null>(
    null,
  );
  const [responsibleId, setResponsibleId] = useState("");
  const [notes, setNotes] = useState("");

  const [planCount, setPlanCount] = useState("1");
  const [planAmount, setPlanAmount] = useState(0);
  const [planFirstDueDate, setPlanFirstDueDate] = useState("");
  const [planFrequency, setPlanFrequency] = useState<
    "weekly" | "fortnightly" | "monthly"
  >("monthly");

  const [rows, setRows] = useState<Row[]>([]);
  const [users, setUsers] = useState<{ id: number; name: string }[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  // Guarda síncrona contra duplo clique/duplo submit — `submitting` (estado)
  // só reflete no próximo render, o que não é rápido o suficiente para
  // bloquear dois cliques quase simultâneos no botão de confirmar.
  const submittingRef = useRef(false);

  useEffect(() => {
    fetch("/api/painel/advogados")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setUsers(d?.users ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!initialClientId) return;
    fetch(`/api/painel/clientes/${initialClientId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (d) =>
          d?.client &&
          setClient({
            id: d.client.id,
            label: d.client.name,
            sublabel: d.client.company,
          }),
      )
      .catch(() => {});
  }, [initialClientId]);

  // Trocar de cliente invalida o processo escolhido — um acordo só pode
  // vincular a um processo do mesmo cliente.
  useEffect(() => {
    setLinkedProcess(null);
  }, [client]);

  function regenerateRows() {
    if (
      rows.length > 0 &&
      rows.some(
        (r) => r.adjustmentAmount || r.discountAmount || r.customNote,
      ) &&
      !confirm(
        "Já existem parcelas personalizadas nesta tabela. Gerar novamente vai substituir todas elas. Continuar?",
      )
    ) {
      return;
    }
    setRows(
      buildRows(
        Number(planCount) || 0,
        planAmount,
        planFirstDueDate,
        planFrequency,
      ),
    );
  }

  function updateRow(key: string, patch: Partial<Row>) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  }

  function restoreRow(key: string) {
    updateRow(key, {
      baseAmount: planAmount,
      adjustmentAmount: 0,
      discountAmount: 0,
      customNote: "",
    });
  }

  const totals = useMemo(() => {
    const base = rows.reduce((sum, r) => sum + r.baseAmount, 0);
    const adjustments = rows.reduce((sum, r) => sum + r.adjustmentAmount, 0);
    const discounts = rows.reduce((sum, r) => sum + r.discountAmount, 0);
    const final = base + adjustments - discounts;
    const customized = rows.filter(
      (r) => r.adjustmentAmount || r.discountAmount || r.customNote,
    );
    return { base, adjustments, discounts, final, customized };
  }, [rows]);

  function validate(): string | null {
    if (!client) return "Selecione o cliente";
    if (!noProcess && !linkedProcess)
      return 'Selecione um processo ou marque "Acordo sem processo vinculado"';
    if (rows.length === 0)
      return "Gere ao menos uma parcela antes de continuar";
    for (const row of rows) {
      if (!row.dueDate) return "Toda parcela precisa de um vencimento";
      if (row.baseAmount + row.adjustmentAmount - row.discountAmount <= 0)
        return "O valor final de cada parcela deve ser maior que zero";
    }
    return null;
  }

  function goToReview(event: React.FormEvent) {
    event.preventDefault();
    const message = validate();
    if (message) {
      setError(message);
      return;
    }
    setError(null);
    setReviewing(true);
  }

  async function confirmCreate() {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setError(null);
    const payload = {
      clientId: client?.id,
      processId: noProcess ? undefined : linkedProcess?.id,
      responsibleId: responsibleId || undefined,
      notes,
      installments: rows.map((row) => ({
        dueDate: row.dueDate,
        baseAmount: row.baseAmount,
        adjustmentAmount: row.adjustmentAmount,
        discountAmount: row.discountAmount,
        customNote: row.customNote || undefined,
      })),
    };
    const parsed = createAgreementSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || "Revise os campos");
      setReviewing(false);
      submittingRef.current = false;
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch("/api/painel/acordos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Não foi possível criar o acordo");
      router.push(`/painel/acordos/${result.agreement.id}`);
      router.refresh();
      // Não reseta submittingRef: a navegação já está em curso.
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao salvar");
      setReviewing(false);
      submittingRef.current = false;
    } finally {
      setSubmitting(false);
    }
  }

  const responsibleName = users.find(
    (u) => String(u.id) === responsibleId,
  )?.name;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Novo acordo</h1>
          <p className="text-sm text-gray-500">
            Acordo jurídico é sempre uma receita a receber — as parcelas geram
            lançamentos no Financeiro automaticamente.
          </p>
        </div>
        <Link
          href="/painel/acordos"
          className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800"
        >
          <ArrowLeft className="h-4 w-4" /> Voltar
        </Link>
      </div>

      {error && (
        <div className="rounded-lg border border-danger/30 bg-red-50 p-3 text-sm text-danger">
          {error}
        </div>
      )}

      {!reviewing ? (
        <form onSubmit={goToReview} className="space-y-5">
          <section className="grid grid-cols-1 gap-4 rounded-xl border border-gray-200 bg-white p-5 sm:grid-cols-2">
            <h2 className="sm:col-span-2 text-sm font-semibold text-gray-900">
              Cliente e processo
            </h2>
            <label className="sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-gray-700">
                Cliente *
              </span>
              <EntityCombobox
                value={client}
                onChange={setClient}
                fetchOptions={fetchClientOptions}
                placeholder="Buscar cliente por nome"
              />
            </label>

            <div className="sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-gray-700">
                Processo vinculado
              </span>
              {!client ? (
                <p className="text-sm text-gray-400">
                  Selecione um cliente para buscar os processos dele.
                </p>
              ) : noProcess ? (
                <p className="rounded-lg border border-dashed border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-500">
                  Este acordo não será vinculado a nenhum processo.
                </p>
              ) : (
                <EntityCombobox
                  value={linkedProcess}
                  onChange={setLinkedProcess}
                  fetchOptions={(q) => fetchProcessOptions(q, client.id)}
                  placeholder="Buscar por número, parte contrária ou descrição"
                />
              )}
              <label className="mt-2 flex items-center gap-2 text-sm text-gray-600">
                <input
                  type="checkbox"
                  checked={noProcess}
                  onChange={(e) => {
                    setNoProcess(e.target.checked);
                    if (e.target.checked) setLinkedProcess(null);
                  }}
                  className="rounded border-gray-300 text-brand-primary focus:ring-brand-primary/30"
                />
                Acordo sem processo vinculado
              </label>
            </div>

            <label>
              <span className="mb-1 block text-sm font-medium text-gray-700">
                Responsável
              </span>
              <Select
                value={responsibleId}
                onChange={(e) => setResponsibleId(e.target.value)}
                placeholder="Sem responsável"
              >
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name}
                  </option>
                ))}
              </Select>
            </label>
            <label className="sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-gray-700">
                Observações
              </span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                maxLength={2000}
                className={inputClass}
              />
            </label>
          </section>

          <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-gray-900">
              Plano de parcelas
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <label>
                <span className="mb-1 block text-sm font-medium text-gray-700">
                  Quantidade de parcelas *
                </span>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={planCount}
                  onChange={(e) => setPlanCount(e.target.value)}
                  className={inputClass}
                />
              </label>
              <CurrencyInput
                label="Valor de cada parcela *"
                value={planAmount}
                onChange={setPlanAmount}
              />
              <label>
                <span className="mb-1 block text-sm font-medium text-gray-700">
                  Primeiro vencimento *
                </span>
                <input
                  type="date"
                  value={planFirstDueDate}
                  onChange={(e) => setPlanFirstDueDate(e.target.value)}
                  className={inputClass}
                />
              </label>
              <label>
                <span className="mb-1 block text-sm font-medium text-gray-700">
                  Periodicidade *
                </span>
                <Select
                  value={planFrequency}
                  onChange={(e) =>
                    setPlanFrequency(e.target.value as typeof planFrequency)
                  }
                  placeholder=""
                >
                  <option value="monthly">Mensal</option>
                  <option value="fortnightly">Quinzenal</option>
                  <option value="weekly">Semanal</option>
                </Select>
              </label>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={regenerateRows}
              leftIcon={<Sparkles className="h-4 w-4" />}
            >
              {rows.length > 0 ? "Gerar parcelas novamente" : "Gerar parcelas"}
            </Button>

            {rows.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-gray-200">
                <table className="min-w-[900px] w-full text-sm">
                  <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                    <tr>
                      {[
                        "Parcela",
                        "Vencimento",
                        "Valor base",
                        "Reforço",
                        "Desconto",
                        "Valor final",
                        "Observação",
                        "",
                      ].map((label) => (
                        <th key={label} className="px-3 py-2">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {rows.map((row, index) => {
                      const final =
                        row.baseAmount +
                        row.adjustmentAmount -
                        row.discountAmount;
                      const customized = Boolean(
                        row.adjustmentAmount ||
                          row.discountAmount ||
                          row.customNote,
                      );
                      return (
                        <tr
                          key={row.key}
                          className={cn(customized && "bg-brand-primary-light")}
                        >
                          <td className="px-3 py-2 font-medium text-gray-700">
                            {index + 1}/{rows.length}
                            {customized && (
                              <span className="ml-1 rounded-full bg-brand-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-brand-primary-active">
                                personalizada
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="date"
                              value={row.dueDate}
                              onChange={(e) =>
                                updateRow(row.key, { dueDate: e.target.value })
                              }
                              className={cn(inputClass, "min-w-[9.5rem]")}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <CurrencyInput
                              value={row.baseAmount}
                              onChange={(v) =>
                                updateRow(row.key, { baseAmount: v })
                              }
                            />
                          </td>
                          <td className="px-3 py-2">
                            <CurrencyInput
                              value={row.adjustmentAmount}
                              onChange={(v) =>
                                updateRow(row.key, { adjustmentAmount: v })
                              }
                            />
                          </td>
                          <td className="px-3 py-2">
                            <CurrencyInput
                              value={row.discountAmount}
                              onChange={(v) =>
                                updateRow(row.key, { discountAmount: v })
                              }
                            />
                          </td>
                          <td className="px-3 py-2 font-semibold text-gray-900">
                            {formatBRL(final)}
                          </td>
                          <td className="px-3 py-2">
                            <input
                              value={row.customNote}
                              onChange={(e) =>
                                updateRow(row.key, {
                                  customNote: e.target.value,
                                })
                              }
                              placeholder="Ex.: reforço contratual"
                              maxLength={300}
                              className={cn(inputClass, "min-w-[10rem]")}
                            />
                          </td>
                          <td className="px-3 py-2">
                            {customized && (
                              <button
                                type="button"
                                onClick={() => restoreRow(row.key)}
                                aria-label="Restaurar valor padrão"
                                title="Restaurar valor padrão"
                                className="text-gray-400 hover:text-brand-primary"
                              >
                                <RotateCcw className="h-4 w-4" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-4">
            <div>
              <p className="text-xs uppercase tracking-wide text-gray-400">
                Valor final previsto
              </p>
              <p className="text-xl font-bold text-gray-900">
                {formatBRL(totals.final)}
              </p>
            </div>
            <Button type="submit" leftIcon={<Save className="h-4 w-4" />}>
              Revisar acordo
            </Button>
          </div>
        </form>
      ) : (
        <section className="space-y-5 rounded-xl border border-gray-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-gray-900">
            Resumo do acordo
          </h2>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
            <SummaryItem label="Cliente" value={client?.label ?? "—"} />
            <SummaryItem
              label="Processo"
              value={
                noProcess
                  ? "Sem processo vinculado"
                  : (linkedProcess?.label ?? "—")
              }
            />
            <SummaryItem
              label="Quantidade de parcelas"
              value={String(rows.length)}
            />
            <SummaryItem
              label="Primeiro vencimento"
              value={
                rows[0]
                  ? new Intl.DateTimeFormat("pt-BR", {
                      timeZone: "America/Sao_Paulo",
                    }).format(new Date(`${rows[0].dueDate}T12:00:00-03:00`))
                  : "—"
              }
            />
            <SummaryItem
              label="Periodicidade"
              value={
                {
                  monthly: "Mensal",
                  fortnightly: "Quinzenal",
                  weekly: "Semanal",
                }[planFrequency]
              }
            />
            <SummaryItem
              label="Responsável"
              value={responsibleName ?? "Não definido"}
            />
            <SummaryItem
              label="Total previsto (base)"
              value={formatBRL(totals.base)}
            />
            <SummaryItem
              label="Total de reforços"
              value={formatBRL(totals.adjustments)}
            />
            <SummaryItem
              label="Total de descontos"
              value={formatBRL(totals.discounts)}
            />
            <SummaryItem
              label="Valor final"
              value={formatBRL(totals.final)}
              emphasis
            />
          </dl>
          {totals.customized.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-medium text-gray-700">
                Parcelas personalizadas ({totals.customized.length})
              </p>
              <ul className="space-y-1 text-sm text-gray-600">
                {totals.customized.map((row) => (
                  <li key={row.key}>
                    Parcela {rows.indexOf(row) + 1}/{rows.length} —{" "}
                    {formatBRL(
                      row.baseAmount +
                        row.adjustmentAmount -
                        row.discountAmount,
                    )}
                    {row.customNote ? ` — ${row.customNote}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setReviewing(false)}
              disabled={submitting}
            >
              Voltar e editar
            </Button>
            <Button
              type="button"
              onClick={confirmCreate}
              loading={submitting}
              leftIcon={<Save className="h-4 w-4" />}
            >
              Confirmar e criar acordo
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}

function SummaryItem({
  label,
  value,
  emphasis,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
}) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-gray-400">{label}</dt>
      <dd
        className={cn("text-sm text-gray-900", emphasis && "text-lg font-bold")}
      >
        {value}
      </dd>
    </div>
  );
}
