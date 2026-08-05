"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import { EntityCombobox, type ComboboxOption } from "./agenda/EntityCombobox";
import { fetchClientOptions } from "./agenda/pickers";
import { createAgreementSchema } from "@/lib/acordos/validation";
import { parseMoneyInput } from "@/lib/money";
import { formatBRL } from "@/lib/financeiro/labels";

const inputClass =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

export default function AcordoForm({
  initialClientId,
}: {
  initialClientId?: number;
}) {
  const router = useRouter();
  const [client, setClient] = useState<ComboboxOption | null>(null);
  const [processId, setProcessId] = useState("");
  const [responsibleId, setResponsibleId] = useState("");
  const [agreementNumber, setAgreementNumber] = useState("");
  const [type, setType] = useState<"receita" | "despesa">("receita");
  const [installmentCount, setInstallmentCount] = useState("1");
  const [installmentAmount, setInstallmentAmount] = useState("");
  const [firstDueDate, setFirstDueDate] = useState("");
  const [frequency, setFrequency] = useState("monthly");
  const [notes, setNotes] = useState("");
  const [users, setUsers] = useState<{ id: number; name: string }[]>([]);
  const [processes, setProcesses] = useState<
    { id: number; processNumber: string }[]
  >([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  useEffect(() => {
    setProcessId("");
    if (!client) {
      setProcesses([]);
      return;
    }
    fetch(`/api/painel/processos?clientId=${client.id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setProcesses(d?.processes ?? []))
      .catch(() => setProcesses([]));
  }, [client]);

  const total = useMemo(
    () =>
      parseMoneyInput(installmentAmount) *
      Math.max(0, Number(installmentCount) || 0),
    [installmentAmount, installmentCount],
  );

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const parsed = createAgreementSchema.safeParse({
      clientId: client?.id,
      processId,
      responsibleId,
      agreementNumber,
      type,
      installmentCount,
      installmentAmount,
      firstDueDate,
      frequency,
      notes,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || "Revise os campos");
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
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao salvar");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Novo acordo</h1>
          <p className="text-sm text-gray-500">
            As parcelas serão criadas também no Financeiro.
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
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      <section className="grid grid-cols-1 gap-4 rounded-xl border border-gray-200 bg-white p-5 sm:grid-cols-2">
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
        <label>
          <span className="mb-1 block text-sm font-medium text-gray-700">
            Empresa
          </span>
          <input
            readOnly
            value={client?.sublabel || "Preenchida pelo cadastro do cliente"}
            className={`${inputClass} bg-gray-50 text-gray-500`}
          />
        </label>
        <label>
          <span className="mb-1 block text-sm font-medium text-gray-700">
            Número do acordo
          </span>
          <input
            value={agreementNumber}
            onChange={(e) => setAgreementNumber(e.target.value)}
            maxLength={80}
            className={inputClass}
          />
        </label>
        <label>
          <span className="mb-1 block text-sm font-medium text-gray-700">
            Processo vinculado
          </span>
          <select
            value={processId}
            onChange={(e) => setProcessId(e.target.value)}
            className={inputClass}
          >
            <option value="">Sem processo</option>
            {processes.map((process) => (
              <option key={process.id} value={process.id}>
                {process.processNumber}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="mb-1 block text-sm font-medium text-gray-700">
            Responsável
          </span>
          <select
            value={responsibleId}
            onChange={(e) => setResponsibleId(e.target.value)}
            className={inputClass}
          >
            <option value="">Sem responsável</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="sm:col-span-2">
          <legend className="mb-1 text-sm font-medium text-gray-700">
            Tipo *
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {(["receita", "despesa"] as const).map((value) => (
              <label
                key={value}
                className={`cursor-pointer rounded-lg border p-3 text-center text-sm font-medium ${type === value ? "border-primary bg-primary/5 text-primary-dark" : "border-gray-200 text-gray-600"}`}
              >
                <input
                  type="radio"
                  className="sr-only"
                  checked={type === value}
                  onChange={() => setType(value)}
                />
                {value === "receita" ? "Valor a receber" : "Valor a pagar"}
              </label>
            ))}
          </div>
        </fieldset>
        <label>
          <span className="mb-1 block text-sm font-medium text-gray-700">
            Quantidade de parcelas *
          </span>
          <input
            type="number"
            min={1}
            max={120}
            value={installmentCount}
            onChange={(e) => setInstallmentCount(e.target.value)}
            className={inputClass}
          />
        </label>
        <label>
          <span className="mb-1 block text-sm font-medium text-gray-700">
            Valor de cada parcela *
          </span>
          <input
            inputMode="decimal"
            value={installmentAmount}
            onChange={(e) => setInstallmentAmount(e.target.value)}
            placeholder="0,00"
            className={inputClass}
          />
        </label>
        <label>
          <span className="mb-1 block text-sm font-medium text-gray-700">
            Primeiro vencimento *
          </span>
          <input
            type="date"
            value={firstDueDate}
            onChange={(e) => setFirstDueDate(e.target.value)}
            className={inputClass}
          />
        </label>
        <label>
          <span className="mb-1 block text-sm font-medium text-gray-700">
            Periodicidade *
          </span>
          <select
            value={frequency}
            onChange={(e) => setFrequency(e.target.value)}
            className={inputClass}
          >
            <option value="monthly">Mensal</option>
            <option value="fortnightly">Quinzenal</option>
            <option value="weekly">Semanal</option>
          </select>
        </label>
        <label className="sm:col-span-2">
          <span className="mb-1 block text-sm font-medium text-gray-700">
            Observações
          </span>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={4}
            maxLength={2000}
            className={inputClass}
          />
        </label>
      </section>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-gray-400">
            Total previsto
          </p>
          <p className="text-xl font-bold text-gray-900">
            {Number.isFinite(total) ? formatBRL(total) : formatBRL(0)}
          </p>
        </div>
        <button
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-50"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}{" "}
          Criar acordo e parcelas
        </button>
      </div>
    </form>
  );
}
