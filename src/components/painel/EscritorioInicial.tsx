"use client";

import { useEffect, useState } from "react";
import type { SetupChoice } from "@/lib/config/office-setup";

type Step = "areas" | "payments";

/**
 * Perguntas da primeira entrada: áreas de atuação e formas de pagamento.
 * As respostas gravam as duas listas em Configurações.
 */
export default function EscritorioInicial() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("areas");
  const [areas, setAreas] = useState<SetupChoice[]>([]);
  const [payments, setPayments] = useState<SetupChoice[]>([]);
  const [chosenAreas, setChosenAreas] = useState<string[]>([]);
  const [chosenPayments, setChosenPayments] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/painel/config/escritorio")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!active || !data?.pending) return;
        setAreas(data.areas ?? []);
        setPayments(data.payments ?? []);
        setOpen(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!open) return null;

  function toggle(
    list: string[],
    value: string,
    setList: (next: string[]) => void,
  ) {
    setList(
      list.includes(value)
        ? list.filter((item) => item !== value)
        : [...list, value],
    );
  }

  async function finish() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/painel/config/escritorio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          areas: chosenAreas,
          payments: chosenPayments,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(data?.error || "Não foi possível salvar agora.");
        return;
      }
      setOpen(false);
      window.dispatchEvent(new Event("legispro-office-setup"));
    } catch {
      setError("Não foi possível salvar agora.");
    } finally {
      setBusy(false);
    }
  }

  const choices = step === "areas" ? areas : payments;
  const chosen = step === "areas" ? chosenAreas : chosenPayments;
  const title =
    step === "areas"
      ? "Quais áreas você trabalha?"
      : "Quais formas de pagamento você aceita?";
  const hint =
    step === "areas"
      ? "Isso vira a lista de Áreas de atuação. Dá para ajustar depois em Configurações."
      : "As marcadas ficam disponíveis nos recebimentos. As outras ficam ocultas.";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="escritorio-inicial-titulo"
        className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl"
      >
        <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
          {step === "areas" ? "Passo 1 de 2" : "Passo 2 de 2"}
        </p>
        <h2
          id="escritorio-inicial-titulo"
          className="mt-1 text-xl font-semibold text-gray-900"
        >
          {title}
        </h2>
        <p className="mt-1 text-sm text-gray-600">{hint}</p>

        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {choices.map((choice) => {
            const checked = chosen.includes(choice.value);
            return (
              <li key={choice.value}>
                <label
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-3 text-sm ${
                    checked
                      ? "border-primary bg-sky-50 text-primary"
                      : "border-gray-200 text-gray-800"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={checked}
                    onChange={() =>
                      step === "areas"
                        ? toggle(chosenAreas, choice.value, setChosenAreas)
                        : toggle(
                            chosenPayments,
                            choice.value,
                            setChosenPayments,
                          )
                    }
                  />
                  {choice.label}
                </label>
              </li>
            );
          })}
        </ul>

        {error ? <p className="mt-3 text-sm text-amber-800">{error}</p> : null}

        <div className="mt-5 flex justify-end gap-2">
          {step === "payments" ? (
            <button
              type="button"
              className="rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700"
              onClick={() => setStep("areas")}
              disabled={busy}
            >
              Voltar
            </button>
          ) : null}
          {step === "areas" ? (
            <button
              type="button"
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              disabled={chosenAreas.length === 0}
              onClick={() => setStep("payments")}
            >
              Continuar
            </button>
          ) : (
            <button
              type="button"
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              disabled={busy || chosenPayments.length === 0}
              onClick={() => void finish()}
            >
              {busy ? "Salvando…" : "Concluir"}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
