"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import type { SetupChoice } from "@/lib/config/office-setup";
import {
  ONBOARDING_ADIADO_EVENT,
  ONBOARDING_ADIADO_KEY,
  REABRIR_ONBOARDING_EVENT,
  chaveAdiamento,
  estaAdiado,
  limparAdiado,
  marcarAdiado,
} from "@/lib/onboarding/adiamento";
import { useEscopoAdiamento } from "./onboarding/EscopoAdiamento";
import { FONTE_PUBLICACOES_JUDICIAIS, TERMOS } from "@/lib/ui/termos-juridicos";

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

/** Etapas visíveis no indicador de progresso. */
export const ONBOARDING_STEPS: ReadonlyArray<{
  id: Step;
  label: string;
  /** Rótulo para telas estreitas (até 640 px). */
  short: string;
}> = [
  { id: "areas", label: "Áreas de atuação", short: "Áreas" },
  { id: "payments", label: "Formas de pagamento", short: "Pagamentos" },
  { id: "monitoring", label: "OAB e monitoramento", short: "OAB" },
];

const CONFIG_OABS = "Configurações → OABs e publicações judiciais";

/**
 * Configuração inicial do escritório (só o Admin, enquanto houver pendência):
 * áreas de atuação, formas de pagamento e, no passo 3, OAB, monitoramento,
 * busca retroativa e avisos. Etapa 2: indicador de progresso, textos
 * objetivos e "Continuar depois" — o pop-up não bloqueia o painel e, adiado,
 * não volta a abrir sozinho; o aviso do painel inicial reabre quando a
 * pessoa quiser. Limites, entitlements e cobrança continuam no servidor.
 */
export default function EscritorioInicial() {
  const chaveAdiado = chaveAdiamento(
    ONBOARDING_ADIADO_KEY,
    useEscopoAdiamento(),
  );
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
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
  const dialogRef = useRef<HTMLElement>(null);

  /** Busca o que está pendente; `force` reabre mesmo se adiado. */
  const load = useCallback(
    (force: boolean) => {
      let active = true;
      fetch("/api/painel/config/escritorio")
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (!active || !data?.pending) return;
          setAreas(data.areas ?? []);
          setPayments(data.payments ?? []);
          setLoaded(true);
          if (!force && estaAdiado(chaveAdiado)) return;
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
    },
    [chaveAdiado],
  );

  useEffect(() => load(false), [load]);

  // O aviso "Continuar configuração" do painel inicial reabre o pop-up.
  useEffect(() => {
    const reopen = () => {
      limparAdiado(chaveAdiado);
      if (loaded) {
        setOpen(true);
        if (!commercial) {
          fetch("/api/painel/monitoramento/onboarding")
            .then((response) => (response.ok ? response.json() : null))
            .then((view) => view?.commercial && setCommercial(view.commercial))
            .catch(() => {});
        }
      } else load(true);
    };
    window.addEventListener(REABRIR_ONBOARDING_EVENT, reopen);
    return () => window.removeEventListener(REABRIR_ONBOARDING_EVENT, reopen);
  }, [chaveAdiado, commercial, load, loaded]);

  const postpone = useCallback(() => {
    if (busy) return;
    marcarAdiado(chaveAdiado);
    setOpen(false);
    window.dispatchEvent(new Event(ONBOARDING_ADIADO_EVENT));
  }, [busy, chaveAdiado]);

  // Foco no diálogo ao abrir; Esc = continuar depois; sem rolar o fundo.
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && step !== "done") postpone();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, postpone, step]);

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
      limparAdiado(chaveAdiado);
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
            `As respostas foram salvas, mas a OAB não. Cadastre em ${CONFIG_OABS}.`,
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

  const stepIndex = ONBOARDING_STEPS.findIndex((s) => s.id === step);
  const current = step === "done" ? ONBOARDING_STEPS.length : stepIndex;
  const progress = Math.round((current / ONBOARDING_STEPS.length) * 100);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-3 sm:p-4">
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="escritorio-inicial-titulo"
        aria-describedby="escritorio-inicial-descricao"
        tabIndex={-1}
        className="relative flex max-h-[92vh] w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-xl [flex-direction:column] focus:outline-none"
      >
        <div className="border-b border-gray-100 px-5 pb-4 pt-5">
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-600">
              Configuração inicial do escritório
            </p>
            {step !== "done" ? (
              <button
                type="button"
                onClick={postpone}
                disabled={busy}
                className="-mr-2 -mt-1 inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-gray-700 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary-dark disabled:opacity-50"
              >
                Continuar depois
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <ol
            className="mt-3 grid grid-cols-3 gap-2"
            aria-label="Etapas da configuração"
          >
            {ONBOARDING_STEPS.map((s, index) => {
              const done = index < current;
              const isCurrent = index === current;
              return (
                <li
                  key={s.id}
                  aria-current={isCurrent ? "step" : undefined}
                  className="flex min-w-0 items-center gap-1.5"
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      done
                        ? "bg-primary text-white"
                        : isCurrent
                          ? "bg-secondary text-primary"
                          : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {done ? <Check className="h-3.5 w-3.5" /> : index + 1}
                  </span>
                  <span
                    className={`min-w-0 text-[11px] leading-tight sm:text-xs ${
                      isCurrent
                        ? "font-semibold text-gray-900"
                        : "text-gray-600"
                    }`}
                  >
                    <span className="sm:hidden" aria-hidden="true">
                      {s.short}
                    </span>
                    <span className="hidden sm:inline">{s.label}</span>
                    <span className="sr-only sm:hidden">{s.label}</span>
                    <span className="sr-only">
                      {done ? " (concluída)" : isCurrent ? " (atual)" : ""}
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>
          <div
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-100"
            role="progressbar"
            aria-label="Progresso da configuração"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <div
              className="h-full rounded-full bg-secondary transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          {step === "areas" || step === "payments" ? (
            <>
              <h2
                id="escritorio-inicial-titulo"
                className="text-xl font-semibold text-gray-900"
              >
                {step === "areas"
                  ? "Em quais áreas o escritório atua?"
                  : "Quais formas de pagamento o escritório aceita?"}
              </h2>
              <p
                id="escritorio-inicial-descricao"
                className="mt-1 text-sm text-gray-700"
              >
                {step === "areas"
                  ? "Elas formam a lista de áreas jurídicas usada em processos e atendimentos. Dá para ajustar depois em Configurações."
                  : "Aparecem ao registrar recebimentos. As desmarcadas só ficam ocultas e podem ser ativadas depois."}
              </p>
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {(step === "areas" ? areas : payments).map((choice) => {
                  const chosen =
                    step === "areas" ? chosenAreas : chosenPayments;
                  const checked = chosen.includes(choice.value);
                  return (
                    <li key={choice.value}>
                      <label
                        className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm ${
                          checked
                            ? "border-primary bg-sky-50 text-primary"
                            : "border-gray-200 text-gray-800"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="h-4 w-4 shrink-0"
                          checked={checked}
                          onChange={() =>
                            step === "areas"
                              ? toggle(
                                  chosenAreas,
                                  choice.value,
                                  setChosenAreas,
                                )
                              : toggle(
                                  chosenPayments,
                                  choice.value,
                                  setChosenPayments,
                                )
                          }
                        />
                        <span className="min-w-0">{choice.label}</span>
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
                className="text-xl font-semibold text-gray-900"
              >
                OAB e monitoramento
              </h2>
              <p
                id="escritorio-inicial-descricao"
                className="mt-1 text-sm text-gray-700"
              >
                Com a OAB, o LegisPro identifica as publicações, intimações e
                comunicações judiciais do escritório. A OAB não dá acesso a
                processos sigilosos nem de terceiros.
              </p>

              <dl className="mt-3 space-y-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-xs">
                <div>
                  <dt className="inline font-semibold text-gray-900">
                    {TERMOS.publicacoes}:
                  </dt>{" "}
                  <dd className="inline text-gray-700">
                    consulta por OAB incluída no seu plano. Fonte:{" "}
                    {FONTE_PUBLICACOES_JUDICIAIS}.
                  </dd>
                </div>
                <div>
                  <dt className="inline font-semibold text-gray-900">
                    {TERMOS.monitoramento}:
                  </dt>{" "}
                  <dd className="inline text-gray-700">
                    {commercial === null
                      ? "verificando o seu plano…"
                      : commercial.entitled
                        ? "contratado. A ativação é feita em até 24 horas depois de concluir."
                        : "disponível nos planos com monitoramento avançado."}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 space-y-3">
                <div>
                  <label
                    htmlFor="onb-nome"
                    className="mb-1 block text-xs font-medium text-gray-700"
                  >
                    Nome profissional{" "}
                    <span className="font-normal text-gray-600">
                      (opcional)
                    </span>
                  </label>
                  <input
                    id="onb-nome"
                    value={professionalName}
                    onChange={(e) => setProfessionalName(e.target.value)}
                    maxLength={120}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
                {oabs.map((oab, index) => (
                  <div key={index} className="flex gap-2">
                    <div className="min-w-0 flex-1">
                      <label
                        htmlFor={`onb-oab-${index}`}
                        className="mb-1 block text-xs font-medium text-gray-700"
                      >
                        {index === 0
                          ? "Número da OAB"
                          : `OAB adicional ${index}`}
                      </label>
                      <input
                        id={`onb-oab-${index}`}
                        value={oab.number}
                        inputMode="numeric"
                        onChange={(e) =>
                          setOabs(
                            oabs.map((o, i) =>
                              i === index
                                ? { ...o, number: e.target.value }
                                : o,
                            ),
                          )
                        }
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`onb-uf-${index}`}
                        className="mb-1 block text-xs font-medium text-gray-700"
                      >
                        UF da inscrição
                      </label>
                      <input
                        id={`onb-uf-${index}`}
                        value={oab.uf}
                        maxLength={2}
                        placeholder="RS"
                        onChange={(e) =>
                          setOabs(
                            oabs.map((o, i) =>
                              i === index
                                ? { ...o, uf: e.target.value.toUpperCase() }
                                : o,
                            ),
                          )
                        }
                        className="w-24 rounded-lg border border-gray-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                ))}
                {oabs.length < maxOabs ? (
                  <button
                    type="button"
                    className="text-xs font-semibold text-primary underline underline-offset-2"
                    onClick={() => setOabs([...oabs, { uf: "", number: "" }])}
                  >
                    + Adicionar outra OAB
                  </button>
                ) : null}
                {commercial?.entitled ? (
                  <label className="flex items-start gap-2 rounded-xl border border-gray-200 px-3 py-2.5 text-sm text-gray-800">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 shrink-0"
                      checked={retro}
                      onChange={(e) => setRetro(e.target.checked)}
                    />
                    <span>
                      {retroLabel(commercial.retroMonths)}
                      <span className="block text-xs text-gray-600">
                        Busca retroativa: traz comunicações anteriores e começa
                        depois da ativação.{" "}
                        {commercial.freeRetroAvailable
                          ? "Gratuita para a primeira OAB do escritório."
                          : "Opcional e cobrada à parte, só depois da sua confirmação."}
                      </span>
                    </span>
                  </label>
                ) : null}
                <fieldset>
                  <legend className="mb-1 text-xs font-medium text-gray-700">
                    Como quer ser avisado de novas comunicações judiciais?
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
                      className="flex min-h-8 items-center gap-2 text-sm text-gray-800"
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
                  <p className="mt-1 text-xs text-gray-600">
                    Dá para mudar essas preferências depois.
                  </p>
                </fieldset>
              </div>
            </>
          ) : null}

          {step === "done" ? (
            <>
              <h2
                id="escritorio-inicial-titulo"
                className="text-xl font-semibold text-gray-900"
              >
                Tudo pronto
              </h2>
              <p
                id="escritorio-inicial-descricao"
                className="mt-2 text-sm text-gray-700"
              >
                {requested > 0
                  ? `Recebemos o pedido de ativação do monitoramento jurídico. Ele fica ativo em até 24 horas; acompanhe em ${CONFIG_OABS}.`
                  : `Você pode cadastrar ou ativar a OAB quando quiser em ${CONFIG_OABS}.`}
              </p>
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
            <p role="alert" className="mt-3 text-sm text-amber-900">
              {error}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-100 px-5 py-3">
          {step === "areas" && chosenAreas.length === 0 ? (
            <p className="mr-auto text-xs text-gray-600">
              Marque ao menos uma área.
            </p>
          ) : null}
          {step === "payments" && chosenPayments.length === 0 ? (
            <p className="mr-auto text-xs text-gray-600">
              Marque ao menos uma forma.
            </p>
          ) : null}
          {step === "payments" || step === "monitoring" ? (
            <button
              type="button"
              className="min-h-10 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-800 hover:bg-gray-50"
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
              className="min-h-10 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              disabled={chosenAreas.length === 0}
              onClick={() => setStep("payments")}
            >
              Continuar
            </button>
          ) : null}
          {step === "payments" ? (
            <button
              type="button"
              className="min-h-10 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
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
                className="min-h-10 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-800 hover:bg-gray-50"
                disabled={busy}
                onClick={() => void finish(true)}
              >
                Cadastrar OAB depois
              </button>
              <button
                type="button"
                className="min-h-10 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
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
              className="min-h-10 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white"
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
