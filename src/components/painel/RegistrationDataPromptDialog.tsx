"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { hasOtherOpenModal } from "./panel-shell-behavior";
import { BrDateInput } from "@/components/ui/BrDateInput";
import { fetchAddressByCep, cepDigits } from "@/lib/cep";
import { maskCep, maskPhone } from "@/lib/br-masks";
import { maskCnpj, maskCpf } from "@/lib/clientes/cpf-cnpj";

/**
 * Feature-077 (LeadForge): o titular que entrou no teste grátis pelo Google
 * completa os dados cadastrais nas últimas 48 h do teste, sem bloquear o uso.
 * O layout só monta este componente para o titular, fora do modo suporte e
 * na janela do teste; a rota confere tudo de novo e pergunta à LeadForge se
 * falta algo. Os dados vão servidor a servidor para a LeadForge; nada daqui
 * vai para análise ou log.
 *
 * Prioridade sobre o lembrete da data de nascimento: enquanto decide ou está
 * aberto, deixa a marca `data-registration-prompt` no DOM e o outro lembrete
 * não abre (um popup por vez). Nunca abre por cima de outra janela.
 */

const API = "/api/painel/dados-cadastrais";

/** Espera as janelas da página abrirem antes de decidir. */
const SETTLE_MS = 1200;

export const REGISTRATION_PROMPT_TITLE =
  "Complete seus dados para continuar usando o LegisPro";

const UFS = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
] as const;

interface PromptValues {
  contactName: string | null;
  personType: "PF" | "PJ" | null;
  cpfCnpj: string | null;
  phone: string | null;
  birthDate: string | null;
  zipCode: string | null;
  streetName: string | null;
  streetNumber: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
}

interface PromptData {
  show: true;
  values: PromptValues;
  birthDateSet: boolean;
  suggestions: { contactName: string | null };
}

interface Form {
  contactName: string;
  personType: "PF" | "PJ";
  cpfCnpj: string;
  phone: string;
  birthDate: string;
  zipCode: string;
  streetName: string;
  streetNumber: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
}

function initialForm(data: PromptData): Form {
  const v = data.values;
  return {
    contactName: v.contactName ?? data.suggestions.contactName ?? "",
    personType: v.personType ?? "PF",
    cpfCnpj: "",
    phone: v.phone ? maskPhone(v.phone) : "",
    birthDate: v.birthDate ?? "",
    zipCode: v.zipCode ? maskCep(v.zipCode) : "",
    streetName: v.streetName ?? "",
    streetNumber: v.streetNumber ?? "",
    complement: v.complement ?? "",
    neighborhood: v.neighborhood ?? "",
    city: v.city ?? "",
    state: v.state ?? "",
  };
}

const inputClass =
  "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30";
const labelClass = "mb-1 block text-sm font-medium text-gray-700";

function FieldError({ id, text }: { id: string; text?: string }) {
  return text ? (
    <p id={id} className="mt-1 text-xs text-red-700">
      {text}
    </p>
  ) : null;
}

export default function RegistrationDataPromptDialog() {
  const [pending, setPending] = useState(true);
  const [data, setData] = useState<PromptData | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const titleId = useId();
  const textId = useId();
  const idp = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);
  const lastCep = useRef("");
  const open = data !== null && form !== null;

  // Pergunta à rota depois que a página assenta. Se houver outra janela
  // aberta (ex.: configuração inicial), espera ela fechar e só então abre:
  // nunca por cima. Enquanto espera, a marca segura o lembrete da data.
  useEffect(() => {
    let cancel = false;
    let observer: MutationObserver | null = null;
    const show = (loaded: PromptData) => {
      lastCep.current = cepDigits(loaded.values.zipCode ?? "");
      setData(loaded);
      setForm(initialForm(loaded));
      setPending(false);
    };
    const timer = window.setTimeout(() => {
      if (cancel) return;
      fetch(API, { headers: { Accept: "application/json" } })
        .then((r) => (r.ok ? r.json() : { show: false }))
        .then((b: { show?: boolean } & Partial<PromptData>) => {
          if (cancel) return;
          if (!b.show || !b.values) {
            setPending(false);
            return;
          }
          const loaded = b as PromptData;
          if (!hasOtherOpenModal(document)) {
            show(loaded);
            return;
          }
          observer = new MutationObserver(() => {
            if (cancel || hasOtherOpenModal(document)) return;
            observer?.disconnect();
            observer = null;
            show(loaded);
          });
          observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ["aria-modal"],
          });
        })
        .catch(() => {
          if (!cancel) setPending(false);
        });
    }, SETTLE_MS);
    return () => {
      cancel = true;
      observer?.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (open)
      dialogRef.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, [open]);

  const close = useCallback(() => {
    setData(null);
    setForm(null);
  }, []);

  const later = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "depois" }),
      });
    } catch {
      // Sem rede: fecha mesmo assim; volta no próximo acesso.
    } finally {
      busyRef.current = false;
      close();
    }
  }, [close]);

  // Esc = "Preencher depois"; Tab fica dentro da janela; fundo sem rolagem.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        void later();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, later]);

  /** Erro de um campo some quando ele é editado (os outros ficam). */
  const clearErrors = (...keys: string[]) =>
    setFieldErrors((current) => {
      if (!keys.some((key) => key in current)) return current;
      const next = { ...current };
      for (const key of keys) delete next[key];
      return next;
    });

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => (f ? { ...f, [key]: value } : f));
    clearErrors(key);
  };

  function onCep(value: string) {
    const masked = maskCep(value);
    set("zipCode", masked);
    const digits = cepDigits(masked);
    if (digits.length !== 8 || digits === lastCep.current) return;
    lastCep.current = digits;
    void fetchAddressByCep(masked).then((addr) => {
      if (!addr) return;
      clearErrors("streetName", "neighborhood", "city", "state");
      setForm((f) =>
        f
          ? {
              ...f,
              streetName: addr.address || f.streetName,
              neighborhood: addr.neighborhood || f.neighborhood,
              city: addr.city || f.city,
              state: (UFS as readonly string[]).includes(addr.state)
                ? addr.state
                : f.state,
            }
          : f,
      );
    });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form || !data || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    setFieldErrors({});
    const digits = (v: string) => v.replace(/\D/g, "");
    try {
      const res = await fetch(API, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactName: form.contactName.trim(),
          personType: form.personType,
          ...(digits(form.cpfCnpj) ? { cpfCnpj: digits(form.cpfCnpj) } : {}),
          phone: digits(form.phone),
          ...(data.birthDateSet ? {} : { birthDate: form.birthDate }),
          zipCode: digits(form.zipCode),
          streetName: form.streetName.trim(),
          streetNumber: form.streetNumber.trim(),
          complement: form.complement.trim(),
          neighborhood: form.neighborhood.trim(),
          city: form.city.trim(),
          state: form.state,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        fieldErrors?: Record<string, string>;
        profileComplete?: boolean;
      };
      if (res.ok && body.profileComplete) {
        close();
        return;
      }
      if (res.ok) {
        setError("Ainda falta preencher algum dado obrigatório.");
        return;
      }
      setFieldErrors(body.fieldErrors ?? {});
      setError(body.error ?? "Não foi possível salvar.");
    } catch {
      setError("Erro de conexão. Tente novamente.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  // Marca de prioridade enquanto decide (o lembrete da data espera).
  if (!open) {
    return pending ? <div data-registration-prompt="" hidden /> : null;
  }

  const savedDocument =
    data.values.cpfCnpj && data.values.personType === form.personType
      ? data.values.cpfCnpj
      : null;
  const err = (key: string) => fieldErrors[key];
  const described = (key: string) =>
    err(key) ? `${idp}-${key}-erro` : undefined;

  return (
    <div
      data-registration-prompt=""
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={textId}
        className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="text-lg font-semibold text-gray-900">
            {REGISTRATION_PROMPT_TITLE}
          </h2>
          <button
            type="button"
            aria-label="Fechar (preencher depois)"
            onClick={() => void later()}
            className="-m-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-gray-500 hover:text-gray-800 focus-visible:outline focus-visible:outline-2"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <p id={textId} className="mt-2 text-sm text-gray-600">
          Seu teste grátis termina em breve. Com estes dados a assinatura fica
          pronta e você não precisa digitá-los de novo na hora de pagar.
        </p>

        <form className="mt-4 space-y-4" onSubmit={save} noValidate>
          <div>
            <label htmlFor={`${idp}-nome`} className={labelClass}>
              Nome completo
            </label>
            <input
              id={`${idp}-nome`}
              autoComplete="name"
              className={inputClass}
              required
              aria-invalid={Boolean(err("contactName"))}
              aria-describedby={described("contactName")}
              value={form.contactName}
              onChange={(e) => set("contactName", e.target.value)}
            />
            <FieldError
              id={`${idp}-contactName-erro`}
              text={err("contactName")}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`${idp}-fone`} className={labelClass}>
                Telefone / WhatsApp
              </label>
              <input
                id={`${idp}-fone`}
                inputMode="tel"
                autoComplete="tel"
                className={inputClass}
                required
                aria-invalid={Boolean(err("phone"))}
                aria-describedby={described("phone")}
                value={form.phone}
                onChange={(e) => set("phone", maskPhone(e.target.value))}
              />
              <FieldError id={`${idp}-phone-erro`} text={err("phone")} />
            </div>
            {data.birthDateSet ? null : (
              <div>
                <label htmlFor={`${idp}-nascimento`} className={labelClass}>
                  Data de nascimento
                </label>
                <BrDateInput
                  id={`${idp}-nascimento`}
                  autoComplete="bday"
                  className={inputClass}
                  aria-invalid={Boolean(err("birthDate"))}
                  aria-describedby={described("birthDate")}
                  value={form.birthDate}
                  onChange={(value) => set("birthDate", value)}
                />
                <FieldError
                  id={`${idp}-birthDate-erro`}
                  text={err("birthDate")}
                />
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor={`${idp}-tipo`} className={labelClass}>
                Pessoa
              </label>
              <select
                id={`${idp}-tipo`}
                className={`${inputClass} min-h-11`}
                value={form.personType}
                onChange={(e) =>
                  setForm((f) =>
                    f
                      ? {
                          ...f,
                          personType: e.target.value as "PF" | "PJ",
                          cpfCnpj: "",
                        }
                      : f,
                  )
                }
              >
                <option value="PF">Física (CPF)</option>
                <option value="PJ">Jurídica (CNPJ)</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor={`${idp}-doc`} className={labelClass}>
                {form.personType === "PF" ? "CPF" : "CNPJ"}
              </label>
              <input
                id={`${idp}-doc`}
                inputMode="numeric"
                className={inputClass}
                required={!savedDocument}
                placeholder={savedDocument ?? undefined}
                aria-invalid={Boolean(err("cpfCnpj"))}
                aria-describedby={
                  described("cpfCnpj") ??
                  (savedDocument ? `${idp}-doc-dica` : undefined)
                }
                value={form.cpfCnpj}
                onChange={(e) =>
                  set(
                    "cpfCnpj",
                    form.personType === "PF"
                      ? maskCpf(e.target.value)
                      : maskCnpj(e.target.value),
                  )
                }
              />
              {savedDocument && !err("cpfCnpj") ? (
                <p
                  id={`${idp}-doc-dica`}
                  className="mt-1 text-xs text-gray-500"
                >
                  Já informado ({savedDocument}). Deixe em branco para manter.
                </p>
              ) : null}
              <FieldError id={`${idp}-cpfCnpj-erro`} text={err("cpfCnpj")} />
            </div>
          </div>

          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold text-gray-900">
              Endereço
            </legend>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor={`${idp}-cep`} className={labelClass}>
                  CEP
                </label>
                <input
                  id={`${idp}-cep`}
                  inputMode="numeric"
                  autoComplete="postal-code"
                  className={inputClass}
                  required
                  placeholder="00000-000"
                  aria-invalid={Boolean(err("zipCode"))}
                  aria-describedby={described("zipCode") ?? `${idp}-cep-dica`}
                  value={form.zipCode}
                  onChange={(e) => onCep(e.target.value)}
                />
                {err("zipCode") ? (
                  <FieldError
                    id={`${idp}-zipCode-erro`}
                    text={err("zipCode")}
                  />
                ) : (
                  <p
                    id={`${idp}-cep-dica`}
                    className="mt-1 text-xs text-gray-500"
                  >
                    Rua, bairro, cidade e UF vêm pelo CEP.
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <label htmlFor={`${idp}-rua`} className={labelClass}>
                  Rua
                </label>
                <input
                  id={`${idp}-rua`}
                  autoComplete="address-line1"
                  className={inputClass}
                  required
                  aria-invalid={Boolean(err("streetName"))}
                  aria-describedby={described("streetName")}
                  value={form.streetName}
                  onChange={(e) => set("streetName", e.target.value)}
                />
                <FieldError
                  id={`${idp}-streetName-erro`}
                  text={err("streetName")}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor={`${idp}-numero`} className={labelClass}>
                  Número
                </label>
                <input
                  id={`${idp}-numero`}
                  className={inputClass}
                  required
                  aria-invalid={Boolean(err("streetNumber"))}
                  aria-describedby={described("streetNumber")}
                  value={form.streetNumber}
                  onChange={(e) => set("streetNumber", e.target.value)}
                />
                <FieldError
                  id={`${idp}-streetNumber-erro`}
                  text={err("streetNumber")}
                />
              </div>
              <div>
                <label htmlFor={`${idp}-compl`} className={labelClass}>
                  Complemento
                </label>
                <input
                  id={`${idp}-compl`}
                  autoComplete="address-line2"
                  className={inputClass}
                  value={form.complement}
                  onChange={(e) => set("complement", e.target.value)}
                />
              </div>
              <div>
                <label htmlFor={`${idp}-bairro`} className={labelClass}>
                  Bairro
                </label>
                <input
                  id={`${idp}-bairro`}
                  className={inputClass}
                  required
                  aria-invalid={Boolean(err("neighborhood"))}
                  aria-describedby={described("neighborhood")}
                  value={form.neighborhood}
                  onChange={(e) => set("neighborhood", e.target.value)}
                />
                <FieldError
                  id={`${idp}-neighborhood-erro`}
                  text={err("neighborhood")}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor={`${idp}-cidade`} className={labelClass}>
                  Cidade
                </label>
                <input
                  id={`${idp}-cidade`}
                  autoComplete="address-level2"
                  className={inputClass}
                  required
                  aria-invalid={Boolean(err("city"))}
                  aria-describedby={described("city")}
                  value={form.city}
                  onChange={(e) => set("city", e.target.value)}
                />
                <FieldError id={`${idp}-city-erro`} text={err("city")} />
              </div>
              <div>
                <label htmlFor={`${idp}-uf`} className={labelClass}>
                  UF
                </label>
                <select
                  id={`${idp}-uf`}
                  className={`${inputClass} min-h-11`}
                  required
                  aria-invalid={Boolean(err("state"))}
                  aria-describedby={described("state")}
                  value={form.state}
                  onChange={(e) => set("state", e.target.value)}
                >
                  <option value="">—</option>
                  {UFS.map((uf) => (
                    <option key={uf} value={uf}>
                      {uf}
                    </option>
                  ))}
                </select>
                <FieldError id={`${idp}-state-erro`} text={err("state")} />
              </div>
            </div>
          </fieldset>

          {error ? (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          ) : null}
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 rounded-lg bg-primary px-4 font-semibold text-white disabled:opacity-60"
            >
              {busy ? "Salvando…" : "Salvar"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void later()}
              className="min-h-11 rounded-lg border border-gray-300 px-4 text-gray-700"
            >
              Preencher depois
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
