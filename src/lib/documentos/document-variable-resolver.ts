/**
 * DocumentVariableResolver — resolvedor central das variáveis `{{chave}}`.
 *
 * Uma única regra para o servidor (emissão definitiva) e para a prévia:
 *
 * 1. `collectAutoValues` lê os dados JÁ CADASTRADOS e autorizados (cliente,
 *    processo, honorários, advogado(a), escritório, datas) e devolve, por
 *    variável, o valor e de onde ele veio. Campo vazio no cadastro continua
 *    vazio: nada é inventado nem "chutado".
 * 2. `resolveDocumentVariables` cruza isso com as variáveis que o modelo usa
 *    e com o que a pessoa revisou/completou no gerador, e diz o que está
 *    resolvido, o que falta, o que é obrigatório e se dá para emitir.
 * 3. `renderResolvedContent` monta o texto: na prévia, o que falta continua
 *    `{{chave}}` (destacado); na emissão, opcional vazio vira linha para
 *    preencher à mão e obrigatório vazio bloqueia a emissão.
 *
 * Módulo puro: sem Prisma, sem fetch. Quem busca os dados (respeitando
 * tenant, escopo e permissão) é `variable-sources.ts`.
 */
import { formatCnpj, formatCpf } from "@/lib/clientes/cpf-cnpj";
import { formatCnj } from "@/lib/processos/cnj";
import { AREA_LABELS, MARITAL_STATUS_LABELS } from "./labels";
import { cityState, fullAddress, type OfficeIdentity } from "./identidade";
import { DOCUMENT_VARIABLES, extractVariableKeys } from "./variables";
import type {
  DocumentVariable,
  VariableCategory,
  VariableRequirement,
} from "./types";

export const DOCUMENT_TIME_ZONE = "America/Sao_Paulo";

/** Linha impressa no lugar de um campo OPCIONAL sem valor. */
export const BLANK_FILL = "____________________";

/* ------------------------------------------------------------------ */
/* Fontes de dados (formato neutro, sem Prisma)                        */
/* ------------------------------------------------------------------ */

export interface ClientSource {
  type: "PF" | "PJ";
  name: string;
  cpf: string | null;
  cnpj: string | null;
  rg: string | null;
  nationality: string | null;
  maritalStatus: string | null;
  profession: string | null;
  address: string | null;
  number: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  zipCode: string | null;
  phone: string | null;
  cellphone: string | null;
  whatsapp: string | null;
  email: string | null;
  monthlyIncome: number | null;
}

export interface ProcessSource {
  processNumber: string | null;
  area: string | null;
  court: string | null;
  district: string | null;
  claimValue: number | null;
  opposingParty: string | null;
}

export interface FeeSource {
  kind: string;
  percentage: number | null;
  fixedAmount: number | null;
  fixedPaymentPlan: string | null;
}

export type LawyerOrigin =
  | "selecionado"
  | "processo"
  | "cliente"
  | "escritorio";

export interface LawyerSource {
  name: string;
  oab: string;
  origin: LawyerOrigin;
}

export interface VariableSources {
  client: ClientSource | null;
  process: ProcessSource | null;
  /**
   * Honorários contratuais ativos do processo. `null` = não consultados
   * (sem processo ou sem permissão para ver processos): nada é deduzido.
   */
  fees: FeeSource[] | null;
  lawyer: LawyerSource | null;
  office: OfficeIdentity;
}

export type AutoSource =
  | "cliente"
  | "processo"
  | "honorarios"
  | "advogado"
  | "escritorio"
  | "sistema";

export interface AutoValue {
  value: string;
  source: AutoSource;
  /** Texto curto para a pessoa conferir a origem ("Cadastro do cliente"). */
  sourceLabel: string;
}

/* ------------------------------------------------------------------ */
/* Formatação                                                          */
/* ------------------------------------------------------------------ */

const brl = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function formatDateBR(d: Date, timeZone = DOCUMENT_TIME_ZONE): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

/** "7 de dezembro de 2026" (dia sem zero à esquerda, no fuso do Brasil). */
export function formatDateExtenso(
  d: Date,
  timeZone = DOCUMENT_TIME_ZONE,
): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

const clean = (v: string | null | undefined) => (v ?? "").trim();

/** Endereço do cliente em uma linha, omitindo partes vazias. */
export function composeClientAddress(c: ClientSource): string {
  const line1 = [clean(c.address), clean(c.number)].filter(Boolean).join(", ");
  const parts = [
    [line1, clean(c.complement)].filter(Boolean).join(" - "),
    clean(c.neighborhood),
    [clean(c.city), clean(c.state)].filter(Boolean).join(" - "),
    clean(c.zipCode) ? `CEP ${clean(c.zipCode)}` : "",
  ].filter(Boolean);
  // Só o CEP, ou só a cidade, não é endereço: falta a rua.
  return line1 ? parts.join(", ") : "";
}

const PAYMENT_PLAN_TEXT: Record<string, string> = { avista: "à vista" };

/* ------------------------------------------------------------------ */
/* 1. Valores automáticos                                              */
/* ------------------------------------------------------------------ */

export function collectAutoValues(
  sources: VariableSources,
  now: Date = new Date(),
): Record<string, AutoValue> {
  const out: Record<string, AutoValue> = {};
  const put = (
    key: string,
    value: string | null | undefined,
    source: AutoSource,
    sourceLabel: string,
  ) => {
    const v = clean(value);
    if (v) out[key] = { value: v, source, sourceLabel };
  };

  const c = sources.client;
  if (c) {
    const label = "Cadastro do cliente";
    put("nome_cliente", c.name, "cliente", label);
    const cpf = c.cpf ? formatCpf(c.cpf) : "";
    const cnpj = c.cnpj ? formatCnpj(c.cnpj) : "";
    put("cpf", cpf, "cliente", label);
    put("cnpj", cnpj, "cliente", label);
    put("documento_cliente", c.type === "PJ" ? cnpj : cpf, "cliente", label);
    put("rg", c.rg, "cliente", label);
    put("nacionalidade", c.nationality, "cliente", label);
    put(
      "estado_civil",
      c.maritalStatus
        ? (MARITAL_STATUS_LABELS[c.maritalStatus] ?? c.maritalStatus)
        : "",
      "cliente",
      label,
    );
    put("profissao", c.profession, "cliente", label);
    put("endereco_cliente", composeClientAddress(c), "cliente", label);
    put(
      "telefone_cliente",
      clean(c.cellphone) || clean(c.phone) || clean(c.whatsapp),
      "cliente",
      label,
    );
    put("email_cliente", c.email, "cliente", label);
    if (c.monthlyIncome != null) {
      put("renda_mensal", brl(c.monthlyIncome), "cliente", label);
    }
  }

  const p = sources.process;
  if (p) {
    // O número é gravado só com dígitos; no documento vai no formato CNJ.
    const number = p.processNumber ? formatCnj(p.processNumber) : "";
    const label = number ? `Processo ${number}` : "Processo selecionado";
    put("numero_processo", number, "processo", label);
    put(
      "tipo_acao",
      p.area ? (AREA_LABELS[p.area] ?? p.area) : "",
      "processo",
      label,
    );
    put("vara", p.court, "processo", label);
    put("comarca", p.district, "processo", label);
    if (p.claimValue != null) {
      put("valor_causa", brl(p.claimValue), "processo", label);
    }
    put("parte_contraria", p.opposingParty, "processo", label);
  }

  // Honorários: só quando há UM único honorário ativo e ele é inequívoco.
  const fees = sources.fees;
  if (fees && fees.length === 1) {
    const fee = fees[0];
    const label = "Honorários cadastrados no processo";
    if (fee.kind === "fixo" && fee.fixedAmount != null && fee.fixedAmount > 0) {
      put("valor_honorarios", brl(fee.fixedAmount), "honorarios", label);
      const plan = fee.fixedPaymentPlan
        ? PAYMENT_PLAN_TEXT[fee.fixedPaymentPlan]
        : undefined;
      put("forma_pagamento", plan, "honorarios", label);
    } else if (
      fee.kind === "percentual" &&
      fee.percentage != null &&
      fee.percentage > 0
    ) {
      const pct = fee.percentage.toLocaleString("pt-BR", {
        maximumFractionDigits: 2,
      });
      put(
        "valor_honorarios",
        `${pct}% sobre o valor da causa`,
        "honorarios",
        label,
      );
    }
  }

  // Advogado(a): nome e OAB SEMPRE do mesmo cadastro.
  const l = sources.lawyer;
  if (l && clean(l.name) && clean(l.oab)) {
    const label = LAWYER_ORIGIN_LABELS[l.origin];
    put("nome_advogado", l.name, "advogado", label);
    put("oab", l.oab, "advogado", label);
  }

  const o = sources.office;
  const officeLabel = "Identidade do escritório";
  put("nome_escritorio", o.name, "escritorio", officeLabel);
  put("cnpj_escritorio", o.cnpj, "escritorio", officeLabel);
  put("endereco_escritorio", fullAddress(o), "escritorio", officeLabel);
  put("telefone_escritorio", o.phone, "escritorio", officeLabel);
  put("email_escritorio", o.email, "escritorio", officeLabel);
  put("cidade_foro", cityState(o), "escritorio", "Cidade/UF do escritório");

  put("data_atual", formatDateBR(now), "sistema", "Data de hoje");
  put("data_extenso", formatDateExtenso(now), "sistema", "Data de hoje");
  if (clean(o.city)) {
    put(
      "local_data",
      `${clean(o.city)}, ${formatDateExtenso(now)}`,
      "sistema",
      "Cidade do escritório e data de hoje",
    );
  }
  return out;
}

export const LAWYER_ORIGIN_LABELS: Record<LawyerOrigin, string> = {
  selecionado: "Advogado(a) escolhido(a) no gerador",
  processo: "Responsável pelo processo",
  cliente: "Responsável pelo cliente",
  escritorio: "Padrão da identidade do escritório",
};

/* ------------------------------------------------------------------ */
/* 2. Resolução                                                        */
/* ------------------------------------------------------------------ */

export type VariableStatus = "auto" | "manual" | "missing";

export interface ResolvedVariable {
  key: string;
  label: string;
  description: string;
  category: VariableCategory | "personalizada";
  required: boolean;
  status: VariableStatus;
  /** Valor final (vazio quando falta). */
  value: string;
  /** Valor do cadastro, quando existe (mesmo que a pessoa tenha trocado). */
  autoValue: string;
  sourceLabel: string | null;
  manualOnly: boolean;
}

export interface VariableResolution {
  variables: ResolvedVariable[];
  /** chave → valor final, só das resolvidas. */
  values: Record<string, string>;
  missingRequired: string[];
  missingOptional: string[];
  canEmit: boolean;
}

const CATALOG = new Map(DOCUMENT_VARIABLES.map((v) => [v.key, v]));

export function isRequired(
  requirement: VariableRequirement,
  clientType: "PF" | "PJ" | null,
): boolean {
  if (requirement === "required") return true;
  if (requirement === "required_pf") return clientType !== "PJ";
  if (requirement === "required_pj") return clientType === "PJ";
  return false;
}

/** Valores digitados: só texto, aparado, sem chave fora do modelo. */
export function sanitizeManualValues(
  manual: Record<string, unknown> | null | undefined,
  allowedKeys: readonly string[],
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!manual) return out;
  const allowed = new Set(allowedKeys);
  for (const [key, raw] of Object.entries(manual)) {
    if (!allowed.has(key) || typeof raw !== "string") continue;
    const v = raw
      .replace(/\{\{|\}\}/g, "")
      .trim()
      .slice(0, 2000);
    if (v) out[key] = v;
  }
  return out;
}

export function resolveDocumentVariables(input: {
  content: string;
  auto: Record<string, AutoValue>;
  manual?: Record<string, unknown> | null;
  clientType: "PF" | "PJ" | null;
}): VariableResolution {
  const keys = extractVariableKeys(input.content);
  const manual = sanitizeManualValues(input.manual, keys);
  const variables: ResolvedVariable[] = keys.map((key) => {
    const def: DocumentVariable | undefined = CATALOG.get(key);
    const auto = input.auto[key];
    const manualValue = manual[key];
    const value = manualValue ?? auto?.value ?? "";
    const status: VariableStatus = manualValue
      ? "manual"
      : auto
        ? "auto"
        : "missing";
    return {
      key,
      label: def?.label ?? key.replace(/_/g, " "),
      description: def?.description ?? "Variável personalizada deste modelo",
      category: def?.category ?? "personalizada",
      // Fora do catálogo: quem escreveu o modelo pediu o dado — obrigatória.
      required: def ? isRequired(def.requirement, input.clientType) : true,
      status,
      value,
      autoValue: auto?.value ?? "",
      sourceLabel: auto?.sourceLabel ?? null,
      manualOnly: def?.manualOnly ?? !def,
    };
  });

  const values: Record<string, string> = {};
  for (const v of variables) if (v.value) values[v.key] = v.value;
  const missingRequired = variables
    .filter((v) => v.status === "missing" && v.required)
    .map((v) => v.key);
  const missingOptional = variables
    .filter((v) => v.status === "missing" && !v.required)
    .map((v) => v.key);
  return {
    variables,
    values,
    missingRequired,
    missingOptional,
    canEmit: missingRequired.length === 0,
  };
}

/* ------------------------------------------------------------------ */
/* 3. Texto final                                                      */
/* ------------------------------------------------------------------ */

export type RenderMode = "preview" | "final";

/**
 * Substitui as variáveis. `preview`: o que falta fica `{{chave}}`.
 * `final`: opcional vazio vira `BLANK_FILL`; obrigatório vazio continua
 * `{{chave}}` — quem chama precisa ter conferido `canEmit` antes.
 */
export function renderResolvedContent(
  content: string,
  resolution: VariableResolution,
  mode: RenderMode,
): string {
  const optional = new Set(resolution.missingOptional);
  return content.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) => {
    const value = resolution.values[key];
    if (value) return value;
    if (mode === "final" && optional.has(key)) return BLANK_FILL;
    return match;
  });
}
