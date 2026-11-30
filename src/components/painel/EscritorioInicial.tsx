"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { SetupChoice } from "@/lib/config/office-setup";

type Step = "areas" | "payments" | "monitoring" | "done";

interface Commercial {
  entitled: boolean;
  oabLimit: number;
  oabsInUse: number;
  retroMonths: number;
  freeRetroAvailable: boolean;
  offer: string;
}

interface Offer {
  code: string;
  href: string;
  message: string;
}

interface OabInput {
  uf: string;
  number: string;
}

const MONTHS_PT: Record<number, string> = {
  1: "do último mês",
  2: "dos últimos dois meses",
  3: "dos últimos três meses",
  6: "dos últimos seis meses",
  12: "dos últimos doze meses",
};

/** Texto do retroativo com o período vindo da LeadForge (padrão: três meses). */
export function retroLabel(months: number): string {
  return `Buscar minhas informações jurídicas ${MONTHS_PT[months] ?? `dos últimos ${months} meses`}`;
}

/**
 * Perguntas da primeira entrada: áreas de atuação, formas de pagamento e
 * (passo 3) o monitoramento jurídico: nome profissional, OAB, OABs
 * adicionais quando o plano permite, busca retroativa (desmarcada) e
 * preferências de aviso. A OAB pode ficar para depois.
 */
export default function EscritorioInicial() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("areas");
  const [areas, setAreas] = useState<SetupChoice[]>([]);
  const [payments, setPayments] = useState<SetupChoice[]>([]);
  const [chosenAreas, setChosenAreas] = useState<string[]>([]);
  const [chosenPayments, setChosenPayments] = useState<string[]>([]);
  const [commercial, setCommercial] = useState<Commercial | null>(null);
  const [professionalName, setProfessionalName] = useState("");
  const [oabs, setOabs] = useState<OabInput[]>([{ uf: "", number: "" }]);
  const [retro, setRetro] = useState(false);
  const [notify, setNotify] = useState({
    email: true,
    painel: true,
    resumoDiario: false,
  });
  const [offers, setOffers] = useState<Offer[]>([]);
  const [requested, setRequested] = useState(0);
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
        return fetch("/api/painel/monitoramento/onboarding")
          .then((response) => (response.ok ? response.json() : null))
          .then((view) => {
            if (active && view?.commercial) setCommercial(view.commercial);
          });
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

  const maxOabs = Math.max(1, Math.min(5, commercial?.oabLimit ?? 1));
  const filledOabs = oabs.filter((o) => o.number.trim() && o.uf.trim());

  async function finish(skipOab: boolean) {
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
      window.dispatchEvent(new Event("legispro-office-setup"));
      const monitoring = await fetch("/api/painel/monitoramento/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          professionalName: professionalName.trim() || undefined,
          oabs: skipOab
            ? []
            : filledOabs.map((o) => ({
                uf: o.uf.trim().toUpperCase(),
                number: o.number.replace(/\D/g, ""),
              })),
          retro: !skipOab && retro,
          notify,
        }),
      });
      const result = await monitoring.json().catch(() => null);
      if (!monitoring.ok) {
        setError(
          (result?.error as string) ||
            "As respostas foram salvas, mas a OAB não. Cadastre em Configurações → OABs e publicações judiciais.",
        );
        return;
      }
      setOffers(result?.offers ?? []);
      setRequested(result?.activations?.length ?? 0);
      setStep("done");
    } catch {
      setError("Não foi possível salvar agora.");
    } finally {
      setBusy(false);
    }
  }

  const stepLabel =
    step === "areas"
      ? "Passo 1 de 3"
      : step === "payments"
        ? "Passo 2 de 3"
        : step === "monitoring"
          ? "Passo 3 de 3"
          : "Pronto";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="escritorio-inicial-titulo"
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"
      >
        <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
          {stepLabel}
        </p>

        {step === "areas" || step === "payments" ? (
          <>
            <h2
              id="escritorio-inicial-titulo"
              className="mt-1 text-xl font-semibold text-gray-900"
            >
              {step === "areas"
                ? "Quais áreas você trabalha?"
                : "Quais formas de pagamento você aceita?"}
            </h2>
            <p className="mt-1 text-sm text-gray-600">
              {step === "areas"
                ? "Isso vira a lista de Áreas de atuação. Dá para ajustar depois em Configurações."
                : "As marcadas ficam disponíveis nos recebimentos. As outras ficam ocultas."}
            </p>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {(step === "areas" ? areas : payments).map((choice) => {
                const chosen = step === "areas" ? chosenAreas : chosenPayments;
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
          </>
        ) : null}

        {step === "monitoring" ? (
          <>
            <h2
              id="escritorio-inicial-titulo"
              className="mt-1 text-xl font-semibold text-gray-900"
            >
              Monitoramento jurídico
            </h2>
            <p className="mt-1 text-sm text-gray-600">
              Com a OAB, o LegisPro acompanha publicações, intimações e
              comunicações judiciais.{" "}
              {commercial?.entitled
                ? "Depois de concluir, a ativação do monitoramento jurídico é feita em até 24 horas."
                : "As publicações judiciais por OAB já estão incluídas no seu plano; o monitoramento jurídico é um módulo adicional."}
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="onb-nome"
                  className="block text-xs text-gray-600 mb-1"
                >
                  Nome profissional
                </label>
                <input
                  id="onb-nome"
                  value={professionalName}
                  onChange={(e) => setProfessionalName(e.target.value)}
                  maxLength={120}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                />
              </div>
              {oabs.map((oab, index) => (
                <div key={index} className="flex gap-2">
                  <div className="flex-1">
                    <label
                      htmlFor={`onb-oab-${index}`}
                      className="block text-xs text-gray-600 mb-1"
                    >
                      {index === 0 ? "Número da OAB" : `OAB adicional ${index}`}
                    </label>
                    <input
                      id={`onb-oab-${index}`}
                      value={oab.number}
                      inputMode="numeric"
                      onChange={(e) =>
                        setOabs(
                          oabs.map((o, i) =>
                            i === index ? { ...o, number: e.target.value } : o,
                          ),
                        )
                      }
                      className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`onb-uf-${index}`}
                      className="block text-xs text-gray-600 mb-1"
                    >
                      UF da inscrição
                    </label>
                    <input
                      id={`onb-uf-${index}`}
                      value={oab.uf}
                      maxLength={2}
                      onChange={(e) =>
                        setOabs(
                          oabs.map((o, i) =>
                            i === index
                              ? { ...o, uf: e.target.value.toUpperCase() }
                              : o,
                          ),
                        )
                      }
                      className="w-20 rounded-lg border border-gray-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              ))}
              {oabs.length < maxOabs ? (
                <button
                  type="button"
                  className="text-xs font-medium text-primary"
                  onClick={() => setOabs([...oabs, { uf: "", number: "" }])}
                >
                  + Adicionar outra OAB
                </button>
              ) : null}
              {commercial?.entitled ? (
                <label className="flex items-start gap-2 text-sm text-gray-800">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4"
                    checked={retro}
                    onChange={(e) => setRetro(e.target.checked)}
                  />
                  <span>
                    {retroLabel(commercial.retroMonths)}
                    <span className="block text-xs text-gray-500">
                      {commercial.freeRetroAvailable
                        ? "Gratuito para a primeira OAB do escritório. Roda depois da ativação."
                        : "Opcional e cobrado à parte, só depois da sua confirmação."}
                    </span>
                  </span>
                </label>
              ) : null}
              <fieldset>
                <legend className="text-xs text-gray-600 mb-1">
                  Como quer ser avisado?
                </legend>
                {(
                  [
                    ["email", "E-mail a cada nova intimação"],
                    ["painel", "Aviso no painel"],
                    ["resumoDiario", "Resumo diário por e-mail"],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 text-sm text-gray-800"
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      checked={notify[key]}
                      onChange={(e) =>
                        setNotify({ ...notify, [key]: e.target.checked })
                      }
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
            </div>
          </>
        ) : null}

        {step === "done" ? (
          <>
            <h2
              id="escritorio-inicial-titulo"
              className="mt-1 text-xl font-semibold text-gray-900"
            >
              Tudo pronto
            </h2>
            {requested > 0 ? (
              <p className="mt-2 text-sm text-gray-700">
                Recebemos o pedido de ativação do monitoramento jurídico. Ele
                fica ativo em até 24 horas; acompanhe em Configurações → OABs e
                publicações judiciais.
              </p>
            ) : (
              <p className="mt-2 text-sm text-gray-700">
                Você pode cadastrar ou ativar a OAB quando quiser em
                Configurações → OABs e publicações judiciais.
              </p>
            )}
            {offers.map((offer) => (
              <div
                key={`${offer.code}-${offer.message}`}
                className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900"
              >
                {offer.message}{" "}
                <Link href={offer.href} className="font-semibold underline">
                  Ver opções
                </Link>
              </div>
            ))}
          </>
        ) : null}

        {error ? (
          <p role="alert" className="mt-3 text-sm text-amber-800">
            {error}
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {step === "payments" || step === "monitoring" ? (
            <button
              type="button"
              className="rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700"
              onClick={() =>
                setStep(step === "payments" ? "areas" : "payments")
              }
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
          ) : null}
          {step === "payments" ? (
            <button
              type="button"
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              disabled={chosenPayments.length === 0}
              onClick={() => setStep("monitoring")}
            >
              Continuar
            </button>
          ) : null}
          {step === "monitoring" ? (
            <>
              <button
                type="button"
                className="rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700"
                disabled={busy}
                onClick={() => void finish(true)}
              >
                Cadastrar OAB depois
              </button>
              <button
                type="button"
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                disabled={busy || filledOabs.length === 0}
                onClick={() => void finish(false)}
              >
                {busy ? "Salvando…" : "Concluir"}
              </button>
            </>
          ) : null}
          {step === "done" ? (
            <button
              type="button"
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white"
              onClick={() => setOpen(false)}
            >
              Ir para o painel
            </button>
          ) : null}
        </div>
      </section>
    </div>
  );
}
