"use client";

import {
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useState,
  type ReactNode,
} from "react";
import { useForm } from "react-hook-form";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  UserSquare2,
  Phone,
  MapPin,
  HandCoins,
  FileText,
  ChevronDown,
  Loader2,
  Sparkles,
  Building2,
} from "lucide-react";
import { createClientSchema } from "@/lib/clientes/validation";
import { maskCpf, maskCnpj } from "@/lib/clientes/cpf-cnpj";
import { MARITAL_STATUSES, type ClientDTO } from "@/lib/clientes/types";
import { applicableCadastroFields } from "@/lib/ia/proposal";
import { fetchAddressByCep, cepDigits } from "@/lib/cep";
import { Button } from "@/components/ui/button";
import { BrDateInput } from "@/components/ui/BrDateInput";
import { Select } from "@/components/ui/Select";
import {
  MARKETING_CHANNELS,
  MARKETING_CHANNEL_LABELS,
  type MarketingChannel,
} from "@/lib/marketing/channels";
import {
  CorrigirTextoIA,
  PreencherCadastroIA,
} from "@/components/painel/ia/IaAssistente";
import HelpHint from "@/components/guia/HelpHint";

interface FormValues {
  type: "PF" | "PJ";
  name: string;
  cpf: string;
  cnpj: string;
  rg: string;
  email: string;
  phone: string;
  cellphone: string;
  whatsapp: string;
  birthDate: string;
  gender: "" | "M" | "F" | "O";
  maritalStatus: "" | (typeof MARITAL_STATUSES)[number];
  profession: string;
  nationality: string;
  company: string;
  companyCnpj: string;
  zipCode: string;
  address: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
  country: string;
  isUnderprivileged: boolean;
  monthlyIncome: string;
  dependents: string;
  isActive: boolean;
  notes: string;
  acquisitionChannel: "" | MarketingChannel;
  referredBy: string;
  /** A5.1A: departamento responsável (obrigatório) e responsável (opcional). */
  departmentId: string;
  responsibleLawyerId: string;
}

const EMPTY: FormValues = {
  type: "PF",
  name: "",
  cpf: "",
  cnpj: "",
  rg: "",
  email: "",
  phone: "",
  cellphone: "",
  whatsapp: "",
  birthDate: "",
  gender: "",
  maritalStatus: "",
  profession: "",
  nationality: "",
  company: "",
  companyCnpj: "",
  zipCode: "",
  address: "",
  number: "",
  complement: "",
  neighborhood: "",
  city: "",
  state: "",
  country: "",
  isUnderprivileged: false,
  monthlyIncome: "",
  dependents: "",
  isActive: true,
  notes: "",
  acquisitionChannel: "",
  departmentId: "",
  responsibleLawyerId: "",
  referredBy: "",
};

const MARITAL_LABELS: Record<(typeof MARITAL_STATUSES)[number], string> = {
  solteiro: "Solteiro(a)",
  casado: "Casado(a)",
  divorciado: "Divorciado(a)",
  viuvo: "Viúvo(a)",
  uniao_estavel: "União estável",
};

function dtoToForm(c: ClientDTO): FormValues {
  const s = (v: string | null): string => v ?? "";
  return {
    type: c.type === "PJ" ? "PJ" : "PF",
    name: c.name,
    cpf: c.cpf ? maskCpf(c.cpf) : "",
    cnpj: c.cnpj ? maskCnpj(c.cnpj) : "",
    rg: s(c.rg),
    email: s(c.email),
    phone: s(c.phone),
    cellphone: s(c.cellphone),
    whatsapp: s(c.whatsapp),
    birthDate: s(c.birthDate),
    gender: (c.gender as FormValues["gender"]) ?? "",
    maritalStatus: (c.maritalStatus as FormValues["maritalStatus"]) ?? "",
    profession: s(c.profession),
    nationality: s(c.nationality),
    company: s(c.company),
    companyCnpj: c.companyCnpj ? maskCnpj(c.companyCnpj) : "",
    zipCode: s(c.zipCode),
    address: s(c.address),
    number: s(c.number),
    complement: s(c.complement),
    neighborhood: s(c.neighborhood),
    city: s(c.city),
    state: s(c.state),
    country: s(c.country),
    isUnderprivileged: c.isUnderprivileged,
    monthlyIncome: c.monthlyIncome != null ? String(c.monthlyIncome) : "",
    dependents: String(c.dependents ?? 0),
    isActive: c.isActive,
    notes: s(c.notes),
    acquisitionChannel:
      (c.acquisitionChannel as FormValues["acquisitionChannel"]) ?? "",
    departmentId: c.departmentId != null ? String(c.departmentId) : "",
    responsibleLawyerId:
      c.responsibleLawyerId != null ? String(c.responsibleLawyerId) : "",
    referredBy: s(c.referredBy),
  };
}

function maskPhone(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 10) {
    return d
      .replace(/(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{4})(\d{1,4})$/, "$1-$2");
  }
  return d
    .replace(/(\d{2})(\d)/, "($1) $2")
    .replace(/(\d{5})(\d{1,4})$/, "$1-$2");
}

function maskCep(v: string): string {
  return v
    .replace(/\D/g, "")
    .slice(0, 8)
    .replace(/(\d{5})(\d{1,3})$/, "$1-$2");
}

const inputClass =
  "w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary";

export default function ClienteForm({ clienteId }: { clienteId?: number }) {
  const router = useRouter();
  const isEdit = clienteId != null;

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    clearErrors,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ defaultValues: EMPTY });

  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [noteSuggestion, setNoteSuggestion] = useState(false);
  const notesId = useId();

  // A5.1A: departamentos, sugestão e responsáveis elegíveis.
  const [departments, setDepartments] = useState<
    { id: number; name: string; isPrimary: boolean }[]
  >([]);
  const [responsibles, setResponsibles] = useState<
    { id: number; name: string }[]
  >([]);
  const [suggestedDepartmentId, setSuggestedDepartmentId] = useState<
    number | null
  >(null);
  useEffect(() => {
    fetch("/api/painel/organizacao/opcoes?recurso=clients")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setDepartments(d.departments);
        setResponsibles(d.responsibles);
        setSuggestedDepartmentId(d.suggestedDepartmentId);
      })
      .catch(() => {});
  }, []);
  const departmentValue = watch("departmentId");
  const responsibleValue = watch("responsibleLawyerId");
  useEffect(() => {
    if (isEdit || suggestedDepartmentId == null || departmentValue) return;
    setValue("departmentId", String(suggestedDepartmentId));
  }, [isEdit, suggestedDepartmentId, departmentValue, setValue]);

  const tipo = watch("type");
  const acquisitionChannel = watch("acquisitionChannel");

  useEffect(() => {
    if (!isEdit) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/painel/clientes/${clienteId}`);
        if (res.ok && active) {
          const { client } = await res.json();
          reset(dtoToForm(client));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [clienteId, isEdit, reset]);

  const onSubmit = async (values: FormValues) => {
    clearErrors();
    setSubmitError(null);

    const parsed = createClientSchema.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string") {
          setError(key as keyof FormValues, { message: issue.message });
        }
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(
        isEdit ? `/api/painel/clientes/${clienteId}` : "/api/painel/clientes",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || "Não foi possível salvar o cliente.");
        return;
      }
      router.push(`/painel/clientes/${data.client.id}`);
      router.refresh();
    } catch {
      setSubmitError("Erro de rede ao salvar o cliente.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-gray-400 py-20 justify-center">
        <Loader2 className="w-5 h-5 animate-spin" /> Carregando cliente…
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 max-w-3xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">
            {isEdit ? "Editar cliente" : "Novo cliente"}
          </h1>
          <p className="text-sm text-gray-500">
            Dados cadastrais do cliente do escritório.
          </p>
        </div>
        <Link
          href={isEdit ? `/painel/clientes/${clienteId}` : "/painel/clientes"}
          className="legis-outline-danger inline-flex min-h-10 items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold"
        >
          Cancelar
        </Link>
      </div>

      {/* Feature-027.5: a IA propõe, a pessoa marca o que aplicar e salva. */}
      <PreencherCadastroIA
        onApply={(fields) => {
          const textKeys = Object.keys(EMPTY).filter(
            (k) => typeof EMPTY[k as keyof FormValues] === "string",
          );
          for (const [key, value] of applicableCadastroFields(
            fields,
            textKeys,
          )) {
            setValue(key as keyof FormValues, value as never, {
              shouldDirty: true,
            });
          }
        }}
      />

      {/* Tipo PF / PJ */}
      <div className="flex gap-2">
        {(["PF", "PJ"] as const).map((t) => (
          <label
            key={t}
            className={`relative flex-1 cursor-pointer rounded-xl border px-4 py-3 text-sm font-medium transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-primary ${
              tipo === t
                ? "border-brand-primary bg-brand-primary-light text-brand-primary-active"
                : "border-gray-200 text-gray-600 hover:bg-gray-50"
            }`}
          >
            <input
              type="radio"
              value={t}
              {...register("type")}
              className="absolute h-px w-px overflow-hidden border-0 p-0 opacity-0"
            />
            {t === "PF" ? "Pessoa Física" : "Pessoa Jurídica"}
          </label>
        ))}
      </div>

      {/* Identificação */}
      <Section title="Identificação" icon={UserSquare2}>
        <Field
          full
          label={tipo === "PJ" ? "Razão social" : "Nome completo"}
          error={errors.name?.message}
        >
          <input
            {...register("name")}
            className={inputClass}
            placeholder={tipo === "PJ" ? "Empresa LTDA" : "Nome do cliente"}
          />
        </Field>

        {tipo === "PF" ? (
          <>
            <Field label="CPF" error={errors.cpf?.message}>
              <input
                {...register("cpf")}
                onChange={(e) => setValue("cpf", maskCpf(e.target.value))}
                inputMode="numeric"
                className={inputClass}
                placeholder="000.000.000-00"
              />
            </Field>
            <Field label="RG" error={errors.rg?.message}>
              <input {...register("rg")} className={inputClass} />
            </Field>
          </>
        ) : (
          <>
            <Field label="CNPJ" error={errors.cnpj?.message}>
              <input
                {...register("cnpj")}
                onChange={(e) => setValue("cnpj", maskCnpj(e.target.value))}
                inputMode="numeric"
                className={inputClass}
                placeholder="00.000.000/0000-00"
              />
            </Field>
            <Field label="Inscrição estadual / RG" error={errors.rg?.message}>
              <input {...register("rg")} className={inputClass} />
            </Field>
          </>
        )}
      </Section>

      {/* Contato */}
      <Section title="Contato" icon={Phone}>
        <Field full label="E-mail" error={errors.email?.message}>
          <input
            {...register("email")}
            type="email"
            className={inputClass}
            placeholder="cliente@email.com"
          />
        </Field>
        <Field label="Telefone" error={errors.phone?.message}>
          <input
            {...register("phone")}
            onChange={(e) => setValue("phone", maskPhone(e.target.value))}
            inputMode="numeric"
            className={inputClass}
            placeholder="(00) 0000-0000"
          />
        </Field>
        <Field label="Celular" error={errors.cellphone?.message}>
          <input
            {...register("cellphone")}
            onChange={(e) => setValue("cellphone", maskPhone(e.target.value))}
            inputMode="numeric"
            className={inputClass}
            placeholder="(00) 00000-0000"
          />
        </Field>
        <Field label="WhatsApp" error={errors.whatsapp?.message}>
          <input
            {...register("whatsapp")}
            onChange={(e) => setValue("whatsapp", maskPhone(e.target.value))}
            inputMode="numeric"
            className={inputClass}
            placeholder="(00) 00000-0000"
          />
        </Field>
      </Section>

      {/* Dados pessoais (PF) */}
      {tipo === "PF" && (
        <Section title="Dados pessoais" icon={UserSquare2} defaultOpen={false}>
          <Field label="Data de nascimento" error={errors.birthDate?.message}>
            <BrDateInput
              id="cliente-nascimento"
              value={watch("birthDate")}
              onChange={(value) =>
                setValue("birthDate", value, {
                  shouldDirty: true,
                  shouldValidate: true,
                })
              }
              className={inputClass}
              withCalendar
            />
          </Field>
          <Field label="Sexo" error={errors.gender?.message}>
            <Select {...register("gender")} placeholder="—">
              <option value="M">Masculino</option>
              <option value="F">Feminino</option>
              <option value="O">Outro</option>
            </Select>
          </Field>
          <Field label="Estado civil" error={errors.maritalStatus?.message}>
            <Select {...register("maritalStatus")} placeholder="—">
              {MARITAL_STATUSES.map((m) => (
                <option key={m} value={m}>
                  {MARITAL_LABELS[m]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Profissão" error={errors.profession?.message}>
            <input {...register("profession")} className={inputClass} />
          </Field>
          <Field label="Nacionalidade" error={errors.nationality?.message}>
            <input
              {...register("nationality")}
              className={inputClass}
              placeholder="Brasileira"
            />
          </Field>
          <Field label="Empresa onde trabalha" error={errors.company?.message}>
            <input {...register("company")} className={inputClass} />
          </Field>
        </Section>
      )}

      {/* Endereço */}
      <Section title="Endereço" icon={MapPin} defaultOpen={false}>
        <Field label="CEP" error={errors.zipCode?.message}>
          <input
            {...register("zipCode")}
            onChange={(e) => {
              const masked = maskCep(e.target.value);
              setValue("zipCode", masked);
              // Ao completar o CEP, busca o endereço (ViaCEP) e preenche.
              if (cepDigits(masked).length === 8) {
                void fetchAddressByCep(masked).then((addr) => {
                  if (!addr) return;
                  if (addr.address) setValue("address", addr.address);
                  if (addr.neighborhood)
                    setValue("neighborhood", addr.neighborhood);
                  if (addr.city) setValue("city", addr.city);
                  if (addr.state) setValue("state", addr.state);
                });
              }
            }}
            inputMode="numeric"
            className={inputClass}
            placeholder="00000-000"
          />
          <p className="text-xs text-gray-400 mt-1">
            O endereço é preenchido automaticamente pelo CEP.
          </p>
        </Field>
        <Field label="Logradouro" error={errors.address?.message}>
          <input {...register("address")} className={inputClass} />
        </Field>
        <Field label="Número" error={errors.number?.message}>
          <input {...register("number")} className={inputClass} />
        </Field>
        <Field label="Complemento" error={errors.complement?.message}>
          <input {...register("complement")} className={inputClass} />
        </Field>
        <Field label="Bairro" error={errors.neighborhood?.message}>
          <input {...register("neighborhood")} className={inputClass} />
        </Field>
        <Field label="Cidade" error={errors.city?.message}>
          <input {...register("city")} className={inputClass} />
        </Field>
        <Field label="UF" error={errors.state?.message}>
          <input
            {...register("state")}
            className={inputClass}
            maxLength={2}
            placeholder="RS"
          />
        </Field>
      </Section>

      {/* Socioeconômico */}
      <Section title="Socioeconômico" icon={HandCoins} defaultOpen={false}>
        <Field full label="" error={errors.isUnderprivileged?.message}>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" {...register("isUnderprivileged")} />
            Beneficiário da gratuidade de justiça
          </label>
        </Field>
        <Field label="Renda mensal (R$)" error={errors.monthlyIncome?.message}>
          <input
            {...register("monthlyIncome")}
            inputMode="decimal"
            className={inputClass}
            placeholder="0,00"
          />
        </Field>
        <Field label="Dependentes" error={errors.dependents?.message}>
          <input
            {...register("dependents")}
            inputMode="numeric"
            className={inputClass}
            placeholder="0"
          />
        </Field>
      </Section>

      {/* A5.1A: responsabilidade organizacional */}
      <Section title="Responsabilidade" icon={Building2} defaultOpen>
        <div className="sm:col-span-2">
          <HelpHint guide="responsabilidade.cadastro">
            <span className="text-sm font-medium text-gray-700">
              Como funcionam departamento e responsável
            </span>
          </HelpHint>
        </div>
        <Field
          label="Departamento responsável *"
          error={errors.departmentId?.message}
        >
          <Select
            {...register("departmentId", {
              required: "Escolha o departamento responsável.",
            })}
            placeholder="Selecione"
          >
            {departmentValue &&
            !departments.some((d) => String(d.id) === departmentValue) ? (
              <option value={departmentValue}>
                Departamento atual (inativo)
              </option>
            ) : null}
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.isPrimary ? `${d.name} (principal)` : d.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Usuário responsável"
          error={errors.responsibleLawyerId?.message}
        >
          <Select {...register("responsibleLawyerId")} placeholder="—">
            {responsibleValue &&
            !responsibles.some((r) => String(r.id) === responsibleValue) ? (
              <option value={responsibleValue}>
                Responsável atual (sem acesso)
              </option>
            ) : null}
            {responsibles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>
        </Field>
        <p className="sm:col-span-2 text-xs text-gray-500">
          {isEdit
            ? "Trocar o departamento ou o responsável fica registrado na auditoria. Os processos do cliente não mudam de departamento."
            : "Sugerido pelo seu departamento. Só aparecem responsáveis com acesso a clientes."}
        </p>
      </Section>

      {/* Origem */}
      <Section title="Origem" icon={FileText} defaultOpen={false}>
        <Field label="Como esse cliente conheceu o escritório?">
          <Select
            {...register("acquisitionChannel")}
            placeholder="Não informado"
          >
            {MARKETING_CHANNELS.filter(
              (c) => c !== "MANUAL" && c !== "ORGANICO",
            ).map((c) => (
              <option key={c} value={c}>
                {MARKETING_CHANNEL_LABELS[c]}
              </option>
            ))}
          </Select>
        </Field>
        {acquisitionChannel === "INDICACAO" && (
          <Field label="Indicado por">
            <input
              {...register("referredBy")}
              className={inputClass}
              maxLength={180}
            />
          </Field>
        )}
        <p className="sm:col-span-2 text-xs text-gray-400">
          Preencha só quando o cadastro for manual — clientes convertidos de um
          Lead do CRM já têm a origem rastreada automaticamente.
        </p>
      </Section>

      {/* Observações */}
      <Section title="Observações" icon={FileText} defaultOpen={false}>
        <Field full label="" error={errors.notes?.message}>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label
              htmlFor={notesId}
              className="text-sm font-medium text-gray-700"
            >
              Anotações internas
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setNoteSuggestion(true)}
            >
              <Sparkles className="h-4 w-4" /> Gerar sugestão
            </Button>
          </div>
          <textarea
            id={notesId}
            {...register("notes")}
            rows={4}
            className={inputClass}
          />
          {noteSuggestion && (
            <p className="mt-1 text-xs text-gray-500">
              O botão já está na tela. A sugestão por IA entra no servidor
              depois — nada é enviado agora e o texto continua editável à mão.
            </p>
          )}
          <CorrigirTextoIA
            value={watch("notes")}
            onApply={(text) => setValue("notes", text, { shouldDirty: true })}
          />
        </Field>
        {isEdit && (
          <Field full label="" error={errors.isActive?.message}>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" {...register("isActive")} />
              Cliente ativo
            </label>
          </Field>
        )}
      </Section>

      {submitError && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
          {submitError}
        </p>
      )}

      <div className="flex items-center gap-3">
        <Button type="submit" loading={submitting}>
          {isEdit ? "Salvar alterações" : "Cadastrar cliente"}
        </Button>
        <Link
          href={isEdit ? `/painel/clientes/${clienteId}` : "/painel/clientes"}
          className="legis-outline-danger inline-flex min-h-10 items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}

function Section({
  title,
  icon: Icon,
  children,
  defaultOpen = true,
}: {
  title: string;
  icon: typeof UserSquare2;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary/25"
      >
        <span className="flex items-center gap-2 font-medium text-gray-900">
          <Icon className="w-4 h-4 text-primary" />
          {title}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-gray-400 transition-transform ${open ? "" : "-rotate-90"}`}
        />
      </button>
      {open && (
        <div
          id={panelId}
          className="px-4 pb-4 grid grid-cols-1 sm:grid-cols-2 gap-4"
        >
          {children}
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  error,
  children,
  full,
}: {
  label: string;
  error?: string;
  children: ReactNode;
  full?: boolean;
}) {
  const inputId = useId();
  const child = isValidElement<{ id?: string }>(children)
    ? cloneElement(children, { id: children.props.id ?? inputId })
    : children;
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-gray-700 mb-1"
        >
          {label}
        </label>
      )}
      {child}
      {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
    </div>
  );
}
