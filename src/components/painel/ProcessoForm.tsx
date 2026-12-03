"use client";

import LimitReachedNotice from "@/components/plano/LimitReachedNotice";
import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { useForm } from "react-hook-form";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, Search, X } from "lucide-react";
import { createProcessSchema } from "@/lib/processos/validation";
import { cnjValidationMessage, maskCnj, onlyDigits } from "@/lib/processos/cnj";
import {
  comparableFieldValue,
  describeFieldSource,
  parseFieldSources,
  type FieldSources,
  type SourcedField,
} from "@/lib/processos/field-sources";
import type { CnjLookupResult } from "@/lib/processos/cnj-lookup";
import { formatDateBR } from "@/lib/datas";
import ConsultaCnjPainel, {
  type ConsultaCnjEstado,
  type SituacaoCampo,
} from "./processos/ConsultaCnjPainel";
import { useSystemOptions } from "@/hooks/useSystemOptions";
import AdversePartyPicker, { type AdversePartyRef } from "./AdversePartyPicker";
import TagPicker from "./TagPicker";
import type { TagRefDTO } from "@/lib/tags/types";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/Select";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { parseMoneyInput } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  AREA_LABELS,
  PROCESS_STATUS_LABELS,
  PRIORITY_LABELS,
} from "@/lib/processos/labels";
import {
  PROCESS_AREAS,
  PROCESS_STATUSES,
  PROCESS_PRIORITIES,
  type ProcessArea,
  type ProcessStatus,
  type ProcessPriority,
} from "@/lib/processos/types";
import { BRAZILIAN_STATES, getCitiesByState } from "@/data/br-locations";
import HelpHint from "@/components/guia/HelpHint";

interface FormValues {
  processNumber: string;
  internalNumber: string;
  area: ProcessArea;
  court: string;
  state: string;
  district: string;
  tribunal: string;
  classe: string;
  status: ProcessStatus;
  priority: ProcessPriority;
  claimValue: string;
  opposingParty: string;
  responsibleLawyerId: string;
  /** A5.1A: departamento responsável (obrigatório). */
  departmentId: string;
  description: string;
  notes: string;
}

const EMPTY: FormValues = {
  processNumber: "",
  internalNumber: "",
  area: "civil",
  court: "",
  state: "",
  district: "",
  tribunal: "",
  classe: "",
  status: "em_andamento",
  priority: "normal",
  claimValue: "",
  opposingParty: "",
  responsibleLawyerId: "",
  departmentId: "",
  description: "",
  notes: "",
};

interface Lawyer {
  id: number;
  name: string;
}
interface DepartmentOption {
  id: number;
  name: string;
  isPrimary: boolean;
}
interface ClientOption {
  id: number;
  name: string;
}

const inputClass =
  "w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary";

/** Campos do formulário que a consulta pelo CNJ pode preencher. */
type LookupFormField = Extract<SourcedField, keyof FormValues>;

const FALHA_CONSULTA =
  "Não foi possível consultar as informações processuais agora. Você pode continuar o cadastro manualmente.";

export default function ProcessoForm({
  processId,
  initialClientId,
  initialCnj,
}: {
  processId?: number;
  initialClientId?: number;
  /** Etapa 3A: CNJ vindo da caixa de publicações (busca ao abrir). */
  initialCnj?: string;
}) {
  const router = useRouter();
  const isEdit = processId != null;

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    setError,
    clearErrors,
    reset,
    getValues,
    formState: { errors, dirtyFields },
  } = useForm<FormValues>({
    defaultValues: {
      ...EMPTY,
      processNumber: initialCnj ? maskCnj(initialCnj) : "",
    },
  });
  const claimValueText = watch("claimValue");
  const processNumberValue = watch("processNumber");
  // Etapa 3A: o painel da consulta compara com o que está digitado.
  watch(["tribunal", "court", "classe", "area"]);
  const stateValue = watch("state");
  const cityOptions = getCitiesByState(stateValue);

  // Áreas configuráveis (Configurações) com fallback nas internas.
  const areaOptions = useSystemOptions(
    "area",
    PROCESS_AREAS.map((a) => ({ value: a, label: AREA_LABELS[a] ?? a })),
  );

  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [quotaHit, setQuotaHit] = useState(false);

  const [lawyers, setLawyers] = useState<Lawyer[]>([]);
  // A5.1A: departamentos ativos e sugestão do servidor.
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [suggestedDepartmentId, setSuggestedDepartmentId] = useState<
    number | null
  >(null);
  /** Departamento atual, mesmo se inativo (edição). */
  const [currentDepartment, setCurrentDepartment] =
    useState<DepartmentOption | null>(null);
  /** Responsável atual que não está mais entre os elegíveis (edição). */
  const [currentResponsible, setCurrentResponsible] = useState<Lawyer | null>(
    null,
  );

  // Etapa 3A: busca pelo CNJ (só no cadastro) e origem dos campos.
  const [consulta, setConsulta] = useState<ConsultaCnjEstado>({
    status: "idle",
  });
  const [vincular, setVincular] = useState(true);
  /** Campos preenchidos com o valor da consulta (a origem vai no envio). */
  const [aceitos, setAceitos] = useState<Set<LookupFormField>>(new Set());
  /** Edição: origem já gravada de cada campo (só exibição). */
  const [origens, setOrigens] = useState<FieldSources>({});
  const consultado = useRef<string | null>(null);
  /** Valores postos pela consulta, para desfazer se o CNJ mudar. */
  const postosPelaConsulta = useRef(new Map<LookupFormField, string>());

  // Cliente (combobox)
  const [clientId, setClientId] = useState<number | null>(null);
  const [clientName, setClientName] = useState("");
  const [parties, setParties] = useState<AdversePartyRef[]>([]);
  const [tags, setTags] = useState<TagRefDTO[]>([]);
  const [clientQuery, setClientQuery] = useState("");
  const [clientResults, setClientResults] = useState<ClientOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);

  // A5.1A: departamentos e responsáveis elegíveis (só quem vê processos).
  useEffect(() => {
    fetch("/api/painel/organizacao/opcoes?recurso=processes")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setLawyers(d.responsibles);
        setDepartments(d.departments);
        setSuggestedDepartmentId(d.suggestedDepartmentId);
      })
      .catch(() => {});
  }, []);

  // Cadastro: sugere o departamento do usuário (ou o principal).
  useEffect(() => {
    if (isEdit || suggestedDepartmentId == null) return;
    if (!getValues("departmentId")) {
      setValue("departmentId", String(suggestedDepartmentId));
    }
  }, [isEdit, suggestedDepartmentId, getValues, setValue]);

  // Edição: carrega o processo
  useEffect(() => {
    if (!isEdit) {
      setLoading(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/painel/processos/${processId}`);
        if (res.ok && active) {
          const { process } = await res.json();
          reset({
            processNumber: maskCnj(process.processNumber),
            internalNumber: process.internalNumber ?? "",
            area: process.area,
            court: process.court ?? "",
            state: process.state ?? "",
            district: process.district ?? "",
            tribunal: process.tribunal ?? "",
            classe: process.classe ?? "",
            status: process.status,
            priority: process.priority,
            claimValue:
              process.claimValue != null ? String(process.claimValue) : "",
            opposingParty: process.opposingParty ?? "",
            responsibleLawyerId:
              process.responsibleLawyerId != null
                ? String(process.responsibleLawyerId)
                : "",
            departmentId:
              process.departmentId != null ? String(process.departmentId) : "",
            description: process.description ?? "",
            notes: process.notes ?? "",
          });
          if (process.departmentId != null) {
            setCurrentDepartment({
              id: process.departmentId,
              name: process.departmentName ?? "Departamento atual",
              isPrimary: false,
            });
          }
          if (process.responsibleLawyerId != null) {
            setCurrentResponsible({
              id: process.responsibleLawyerId,
              name: process.responsibleLawyerName ?? "Responsável atual",
            });
          }
          setClientId(process.clientId);
          setClientName(process.clientName ?? `Cliente #${process.clientId}`);
          setParties(process.adverseParties ?? []);
          setTags(process.tags ?? []);
          setOrigens(parseFieldSources(process.fieldSources));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [processId, isEdit, reset]);

  // Pré-vínculo de cliente (novo processo a partir da ficha do cliente)
  useEffect(() => {
    if (isEdit || !initialClientId) return;
    fetch(`/api/painel/clientes/${initialClientId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.client) {
          setClientId(d.client.id);
          setClientName(d.client.name);
        }
      })
      .catch(() => {});
  }, [initialClientId, isEdit]);

  const lookupResult =
    consulta.status === "done" && !consulta.result.existing
      ? consulta.result
      : null;

  /** Preenche só campos vazios e não tocados; o resto vira sugestão. */
  const aplicarConsulta = useCallback(
    (result: CnjLookupResult) => {
      const preenchidos = new Set<LookupFormField>();
      for (const [key, suggestion] of Object.entries(result.suggestions)) {
        const field = key as LookupFormField;
        if (!suggestion || suggestion.requiresConfirmation) continue;
        const atual = getValues(field);
        if (atual && atual.trim() !== "") continue;
        if (dirtyFields[field]) continue;
        setValue(field, suggestion.value);
        postosPelaConsulta.current.set(field, suggestion.value);
        preenchidos.add(field);
      }
      setAceitos(preenchidos);
      setVincular(true);
      // A5.1B: departamento e responsável sugeridos pela distribuição da OAB,
      // só se a pessoa ainda não mexeu neles (ela confirma ao salvar).
      const destino = result.distribution;
      if (destino?.departmentId != null && !dirtyFields.departmentId) {
        setValue("departmentId", String(destino.departmentId));
      }
      if (
        destino?.responsibleUserId != null &&
        !dirtyFields.responsibleLawyerId &&
        !getValues("responsibleLawyerId")
      ) {
        setValue("responsibleLawyerId", String(destino.responsibleUserId));
      }
    },
    [dirtyFields, getValues, setValue],
  );

  const consultarCnj = useCallback(
    async (masked: string) => {
      const digits = onlyDigits(masked);
      const invalid = cnjValidationMessage(digits);
      consultado.current = digits;
      if (invalid) {
        setConsulta({ status: "invalid", message: invalid });
        return;
      }
      setConsulta({ status: "loading" });
      try {
        const res = await fetch(
          `/api/painel/processos/consulta-cnj?cnj=${digits}`,
        );
        const data = await res.json().catch(() => null);
        if (consultado.current !== digits) return; // o número mudou
        if (res.status === 400 && data?.error) {
          setConsulta({ status: "invalid", message: data.error });
          return;
        }
        if (!res.ok || !data) {
          setConsulta({ status: "error", message: FALHA_CONSULTA });
          return;
        }
        const result = data as CnjLookupResult;
        setConsulta({ status: "done", result });
        if (!result.existing) aplicarConsulta(result);
      } catch {
        if (consultado.current !== digits) return;
        setConsulta({ status: "error", message: FALHA_CONSULTA });
      }
    },
    [aplicarConsulta],
  );

  // Cadastro: ao completar os 20 dígitos, consulta uma vez por número.
  useEffect(() => {
    if (isEdit) return;
    const digits = onlyDigits(processNumberValue);
    if (digits.length < 20) {
      if (consultado.current !== null) {
        consultado.current = null;
        setConsulta({ status: "idle" });
        setAceitos(new Set());
        // O número mudou: desfaz o que a consulta pôs e ninguém mexeu.
        for (const [field, value] of postosPelaConsulta.current) {
          if (getValues(field) === value) setValue(field, EMPTY[field]);
        }
        postosPelaConsulta.current.clear();
      }
      return;
    }
    if (consultado.current === digits) return;
    void consultarCnj(processNumberValue);
  }, [processNumberValue, isEdit, consultarCnj, getValues, setValue]);

  const situacao = (field: SourcedField): SituacaoCampo => {
    const suggestion = lookupResult?.suggestions[field];
    if (!suggestion) return "sugestao";
    const atual = getValues(field as LookupFormField);
    if (
      comparableFieldValue(field, atual) ===
      comparableFieldValue(field, suggestion.value)
    ) {
      return "preenchido";
    }
    return atual && atual.trim() !== "" ? "divergente" : "sugestao";
  };

  const usarSugestao = (field: SourcedField) => {
    const suggestion = lookupResult?.suggestions[field];
    if (!suggestion) return;
    const f = field as LookupFormField;
    setValue(f, suggestion.value, { shouldDirty: true });
    postosPelaConsulta.current.set(f, suggestion.value);
    if (f === "state") setValue("district", "");
    setAceitos((prev) => new Set(prev).add(f));
  };

  const origemDoCampo = (field: SourcedField): string | undefined => {
    const source = origens[field];
    if (!source) return undefined;
    const origem = describeFieldSource(source, (d) => formatDateBR(d));
    return origem + ". Se alterar, passa a ser manual.";
  };

  // Busca de clientes (combobox)
  useEffect(() => {
    if (clientId) return; // já selecionado
    const term = clientQuery.trim();
    if (!term) {
      setClientResults([]);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/painel/clientes?status=active&q=${encodeURIComponent(term)}`,
        );
        if (res.ok) {
          const d = await res.json();
          setClientResults(
            d.clients.map((c: { id: number; name: string }) => ({
              id: c.id,
              name: c.name,
            })),
          );
        }
      } finally {
        setSearching(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [clientQuery, clientId]);

  const selectClient = (c: ClientOption) => {
    setClientId(c.id);
    setClientName(c.name);
    setClientQuery("");
    setClientResults([]);
    setClientError(null);
  };

  const clearClient = () => {
    setClientId(null);
    setClientName("");
  };

  const onSubmit = async (values: FormValues) => {
    clearErrors();
    setSubmitError(null);
    setClientError(null);

    if (!clientId) {
      setClientError("Selecione o cliente do processo.");
      return;
    }

    if (!isEdit && onlyDigits(values.processNumber)) {
      const invalid = cnjValidationMessage(values.processNumber);
      if (invalid) {
        setError("processNumber", { message: invalid });
        return;
      }
    }

    const parsed = createProcessSchema.safeParse({
      ...values,
      clientId,
      adversePartyIds: parties.map((p) => p.id),
      tagIds: tags.map((t) => t.id),
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && key in EMPTY) {
          setError(key as keyof FormValues, { message: issue.message });
        }
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(
        isEdit ? `/api/painel/processos/${processId}` : "/api/painel/processos",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            isEdit || !lookupResult
              ? parsed.data
              : {
                  ...parsed.data,
                  // O servidor confere cada campo contra a fonte.
                  lookupFields: [...aceitos].filter(
                    (field) =>
                      comparableFieldValue(field, values[field]) ===
                      comparableFieldValue(
                        field,
                        lookupResult.suggestions[field]?.value,
                      ),
                  ),
                  linkCommunications: vincular,
                },
          ),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setQuotaHit(data.code === "QUOTA_EXCEEDED");
        setSubmitError(data.error || "Não foi possível salvar o processo.");
        return;
      }
      router.push(`/painel/processos/${data.process.id}`);
      router.refresh();
    } catch {
      setSubmitError("Erro de rede ao salvar o processo.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-gray-400 py-20 justify-center">
        <Loader2 className="w-5 h-5 animate-spin" /> Carregando processo…
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 max-w-3xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">
            {isEdit ? "Editar processo" : "Novo processo"}
          </h1>
          <p className="text-sm text-gray-500">
            Dados do processo e vínculo com o cliente.
          </p>
        </div>
        <Link
          href={isEdit ? `/painel/processos/${processId}` : "/painel/processos"}
          className="text-sm text-gray-500 hover:text-gray-700"
        >
          Cancelar
        </Link>
      </div>

      <section className="bg-white rounded-xl border border-gray-200 p-4 space-y-4">
        <h2 className="text-sm font-semibold text-gray-900">Cliente</h2>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Cliente
          </label>
          {clientId ? (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-gray-200 bg-gray-50">
              <span className="text-sm text-gray-800">{clientName}</span>
              <button
                type="button"
                onClick={clearClient}
                className="text-gray-400 hover:text-gray-700"
                title="Trocar cliente"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={clientQuery}
                onChange={(e) => setClientQuery(e.target.value)}
                placeholder="Buscar cliente por nome, e-mail ou CPF/CNPJ…"
                className={`${inputClass} pl-9`}
              />
              {(clientResults.length > 0 || searching) && (
                <ul className="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-56 overflow-auto">
                  {searching && (
                    <li className="px-3 py-2 text-sm text-gray-400">
                      Buscando…
                    </li>
                  )}
                  {clientResults.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => selectClient(c)}
                        className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                      >
                        {c.name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {clientError && (
            <p className="text-xs text-red-600 mt-1">{clientError}</p>
          )}
        </div>
      </section>

      <section className="bg-white rounded-xl border border-gray-200 p-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <h2 className="sm:col-span-2 text-sm font-semibold text-gray-900">
          Identificação
        </h2>
        <Field
          label="Número do processo (CNJ)"
          error={errors.processNumber?.message}
        >
          <input
            {...register("processNumber")}
            onChange={(e) =>
              setValue("processNumber", maskCnj(e.target.value), {
                shouldDirty: true,
              })
            }
            inputMode="numeric"
            className={inputClass}
            placeholder="0000000-00.0000.0.00.0000"
          />
          {!isEdit && consulta.status === "idle" && (
            <p className="text-xs text-gray-500 mt-1">
              Ao completar o número, o LegisPro busca as informações que o
              escritório já recebeu deste processo.
            </p>
          )}
          {!isEdit &&
            (consulta.status === "error" || consulta.status === "done") && (
              <button
                type="button"
                onClick={() => {
                  consultado.current = null;
                  void consultarCnj(getValues("processNumber"));
                }}
                className="text-xs font-medium text-primary-dark hover:underline mt-1"
              >
                Buscar de novo
              </button>
            )}
        </Field>
        <Field label="Número interno" error={errors.internalNumber?.message}>
          <input {...register("internalNumber")} className={inputClass} />
        </Field>

        {!isEdit && (
          <ConsultaCnjPainel
            estado={consulta}
            situacao={situacao}
            onUsar={usarSugestao}
            vincular={vincular}
            onVincular={setVincular}
            labels={{
              area: (v) =>
                areaOptions.find((a) => a.value === v)?.label ??
                AREA_LABELS[v as ProcessArea] ??
                v,
              state: (v) =>
                BRAZILIAN_STATES.find((st) => st.code === v)?.name ?? v,
            }}
          />
        )}

        <Field
          full
          label="Classe processual"
          error={errors.classe?.message}
          hint={origemDoCampo("classe")}
        >
          <input {...register("classe")} className={inputClass} />
        </Field>

        <Field label="Área" error={errors.area?.message}>
          <Select {...register("area")} placeholder="">
            {areaOptions.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </Select>
        </Field>
        <div className="sm:col-span-2">
          <HelpHint guide="responsabilidade.cadastro">
            <span className="text-sm font-medium text-gray-700">
              Como funcionam departamento e responsável
            </span>
          </HelpHint>
        </div>
        <Field
          label="Departamento responsável"
          error={errors.departmentId?.message}
          hint={
            !isEdit && suggestedDepartmentId != null
              ? "Sugerido pelo seu departamento. Você pode trocar."
              : undefined
          }
        >
          <Select
            {...register("departmentId", {
              required: "Escolha o departamento responsável.",
            })}
            placeholder="Selecione"
          >
            {currentDepartment &&
            !departments.some((d) => d.id === currentDepartment.id) ? (
              <option value={currentDepartment.id}>
                {currentDepartment.name} (inativo)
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
          hint="Opcional. Só aparecem pessoas com acesso a processos."
        >
          <Select {...register("responsibleLawyerId")} placeholder="—">
            {currentResponsible &&
            !lawyers.some((l) => l.id === currentResponsible.id) ? (
              <option value={currentResponsible.id}>
                {currentResponsible.name} (sem acesso atual)
              </option>
            ) : null}
            {lawyers.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </Select>
        </Field>
      </section>

      <section className="bg-white rounded-xl border border-gray-200 p-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <h2 className="sm:col-span-2 text-sm font-semibold text-gray-900">
          Localização
        </h2>
        <Field
          label="Tribunal"
          error={errors.tribunal?.message}
          hint={origemDoCampo("tribunal")}
        >
          <input
            {...register("tribunal")}
            className={inputClass}
            placeholder="Ex.: TJSP, TRT4"
          />
        </Field>
        <Field
          label="Vara / órgão julgador"
          error={errors.court?.message}
          hint={origemDoCampo("court")}
        >
          <input {...register("court")} className={inputClass} />
        </Field>

        <Field
          label="Estado (UF)"
          error={errors.state?.message}
          hint={origemDoCampo("state")}
        >
          <Select
            {...register("state")}
            placeholder="Selecione o estado"
            onChange={(e) => {
              setValue("state", e.target.value);
              setValue("district", "");
            }}
          >
            {BRAZILIAN_STATES.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Comarca" error={errors.district?.message}>
          <input
            {...register("district")}
            list="processo-comarca-opcoes"
            disabled={!stateValue}
            placeholder={
              stateValue ? "Buscar comarca…" : "Selecione o estado primeiro"
            }
            className={cn(
              inputClass,
              "disabled:bg-gray-50 disabled:text-gray-400",
            )}
          />
          <datalist id="processo-comarca-opcoes">
            {cityOptions.map((c) => (
              <option key={c.name} value={c.name} />
            ))}
          </datalist>
        </Field>
      </section>

      <section className="bg-white rounded-xl border border-gray-200 p-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <h2 className="sm:col-span-2 text-sm font-semibold text-gray-900">
          Valores e classificação
        </h2>
        <Field
          label="Valor da causa"
          error={errors.claimValue?.message}
          hint={origemDoCampo("claimValue")}
        >
          <CurrencyInput
            value={claimValueText ? parseMoneyInput(claimValueText) : 0}
            onChange={(value) =>
              setValue("claimValue", value ? String(value) : "")
            }
          />
        </Field>
        <Field label="Partes contrárias (réus)">
          <AdversePartyPicker value={parties} onChange={setParties} />
        </Field>
        <Field label="Tags">
          <TagPicker value={tags} onChange={setTags} />
        </Field>

        <Field label="Prioridade" error={errors.priority?.message}>
          <Select {...register("priority")} placeholder="">
            {PROCESS_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </option>
            ))}
          </Select>
        </Field>
        {isEdit && (
          <Field label="Status" error={errors.status?.message}>
            <Select {...register("status")} placeholder="">
              {PROCESS_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {PROCESS_STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </section>

      <section className="bg-white rounded-xl border border-gray-200 p-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <h2 className="sm:col-span-2 text-sm font-semibold text-gray-900">
          Detalhes
        </h2>
        <Field
          full
          label="Descrição / objeto"
          error={errors.description?.message}
        >
          <textarea
            {...register("description")}
            rows={3}
            className={inputClass}
          />
        </Field>
        <Field full label="Observações internas" error={errors.notes?.message}>
          <textarea {...register("notes")} rows={3} className={inputClass} />
        </Field>
      </section>

      {submitError && quotaHit ? (
        <LimitReachedNotice resource="activeProcesses" message={submitError} />
      ) : submitError ? (
        <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
          {submitError}
        </p>
      ) : null}

      <div className="flex items-center gap-3">
        <Button
          type="submit"
          loading={submitting}
          disabled={
            !isEdit &&
            consulta.status === "done" &&
            consulta.result.existing !== null
          }
        >
          {isEdit ? "Salvar alterações" : "Cadastrar processo"}
        </Button>
        <Link
          href={isEdit ? `/painel/processos/${processId}` : "/painel/processos"}
          className="text-sm text-gray-500 hover:text-gray-700"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}

function Field({
  label,
  error,
  children,
  full,
  hint,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
  full?: boolean;
  /** Etapa 3A: origem do valor gravado (edição). */
  hint?: string;
}) {
  const inputId = useId();
  const child = isValidElement<{ id?: string }>(children)
    ? cloneElement(children, { id: children.props.id ?? inputId })
    : children;
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <label
        htmlFor={inputId}
        className="block text-sm font-medium text-gray-700 mb-1"
      >
        {label}
      </label>
      {child}
      {hint && <p className="text-xs text-gray-500 mt-1">{hint}</p>}
      {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
    </div>
  );
}
