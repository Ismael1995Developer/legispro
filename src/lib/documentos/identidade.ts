/**
 * Identidade textual do escritório nos documentos: nome, advogado(a) que
 * assina por padrão, OAB, CNPJ, endereço e contato. Cada escritório (tenant)
 * tem a sua, gravada em `Tenant.contact` (destino previsto no schema desde a
 * Fase 1.1). A parte visual (logotipo, alinhamento, marca-d'água, margens)
 * fica em `branding.ts`.
 *
 * Sem perfil preenchido, o que dá para deduzir vem do próprio escritório:
 * nome do tenant, primeira OAB cadastrada e CNPJ da unidade principal. Nunca
 * de variável de ambiente global — isso mostraria os dados de um escritório
 * nos documentos de outro (ADR-0007, MJ-004). O que não tiver origem fica
 * vazio: nada é inventado.
 *
 * Módulo puro (sem Prisma): roda no servidor e no navegador.
 */
import { z } from "zod";
import { formatCnpj, onlyDigits } from "@/lib/clientes/cpf-cnpj";
import { normalizeOab } from "@/lib/sij/oab";

export interface OfficeIdentity {
  /** Nome do escritório ou razão social. */
  name: string;
  /** Advogado(a) que assina quando nenhum outro é escolhido. */
  lawyerName: string;
  /** Inscrição na OAB como aparece no documento ("OAB/SP 123.456"). */
  oab: string;
  cnpj: string;
  /** Endereço em uma linha, sem cidade/UF. */
  address: string;
  city: string;
  /** UF com 2 letras. */
  state: string;
  phone: string;
  email: string;
}

export const OFFICE_IDENTITY_KEYS = [
  "name",
  "lawyerName",
  "oab",
  "cnpj",
  "address",
  "city",
  "state",
  "phone",
  "email",
] as const satisfies readonly (keyof OfficeIdentity)[];

export const EMPTY_OFFICE_IDENTITY: OfficeIdentity = {
  name: "",
  lawyerName: "",
  oab: "",
  cnpj: "",
  address: "",
  city: "",
  state: "",
  phone: "",
  email: "",
};

const text = (max: number) => z.string().trim().max(max).default("");

/** Formulário de Configurações → Documentos e identidade visual. */
export const officeIdentitySchema = z.object({
  name: text(160),
  lawyerName: text(160),
  oab: text(60),
  cnpj: z
    .string()
    .trim()
    .default("")
    .refine((v) => v === "" || onlyDigits(v).length === 14, {
      message: "CNPJ deve ter 14 dígitos.",
    })
    .transform((v) => (v === "" ? "" : formatCnpj(v))),
  address: text(240),
  city: text(80),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .default("")
    .refine((v) => v === "" || /^[A-Z]{2}$/.test(v), {
      message: "UF deve ter 2 letras.",
    }),
  phone: text(40),
  email: z
    .string()
    .trim()
    .max(160)
    .default("")
    .refine((v) => v === "" || z.string().email().safeParse(v).success, {
      message: "E-mail inválido.",
    }),
});

/**
 * Lê o que estiver gravado em `Tenant.contact`. Campo com tipo errado ou
 * desconhecido é ignorado: o JSON é livre e nunca pode derrubar a geração.
 */
export function parseStoredIdentity(value: unknown): OfficeIdentity {
  const out: OfficeIdentity = { ...EMPTY_OFFICE_IDENTITY };
  if (!value || typeof value !== "object" || Array.isArray(value)) return out;
  const record = value as Record<string, unknown>;
  for (const key of OFFICE_IDENTITY_KEYS) {
    const v = record[key];
    if (typeof v === "string") out[key] = v.trim();
  }
  return out;
}

/** "SP" + "123456" → "OAB/SP 123.456". Inválido → "". */
export function formatOab(
  uf: string | null | undefined,
  number: string | null | undefined,
): string {
  const key = normalizeOab(uf, number);
  if (!key) return "";
  const [state, digits] = key.split(":");
  return `OAB/${state} ${digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

/** De onde vem cada valor deduzido (mostrado na tela de configuração). */
export interface IdentityFallbacks {
  tenantName: string;
  /** Primeira OAB cadastrada (Configurações → OABs e publicações). */
  primaryOab?: { uf: string; number: string; label: string | null } | null;
  /** CNPJ da unidade principal, se houver. */
  primaryUnitDocument?: string | null;
}

export type IdentitySource = "perfil" | "escritorio" | "oab" | "unidade" | "";

export interface ResolvedOfficeIdentity extends OfficeIdentity {
  /** Origem de cada campo; "" = vazio. */
  sources: Record<keyof OfficeIdentity, IdentitySource>;
}

/** Perfil salvo primeiro; o que faltar, deduzido do próprio escritório. */
export function resolveOfficeIdentity(
  profile: OfficeIdentity,
  fallbacks: IdentityFallbacks,
): ResolvedOfficeIdentity {
  const out = { ...profile } as OfficeIdentity;
  const sources = {} as Record<keyof OfficeIdentity, IdentitySource>;
  for (const key of OFFICE_IDENTITY_KEYS) {
    sources[key] = profile[key] ? "perfil" : "";
  }

  const fill = (
    key: keyof OfficeIdentity,
    value: string | null | undefined,
    source: IdentitySource,
  ) => {
    const v = (value ?? "").trim();
    if (!out[key] && v) {
      out[key] = v;
      sources[key] = source;
    }
  };

  fill("name", fallbacks.tenantName, "escritorio");
  const oab = fallbacks.primaryOab;
  if (oab) {
    // Nome e OAB só são deduzidos JUNTOS, do mesmo cadastro: nunca uma OAB
    // deduzida ao lado de um nome digitado para outra pessoa (ou vice-versa),
    // nem uma OAB cadastrada sem nome (OAB sem a pessoa).
    const oabText = formatOab(oab.uf, oab.number);
    const label = (oab.label ?? "").trim();
    if (!profile.oab && !profile.lawyerName && oabText && label) {
      fill("oab", oabText, "oab");
      fill("lawyerName", label, "oab");
    }
  }
  const unitDoc = fallbacks.primaryUnitDocument;
  if (unitDoc && onlyDigits(unitDoc).length === 14) {
    fill("cnpj", formatCnpj(unitDoc), "unidade");
  }

  return { ...out, sources };
}

/** Tira `sources`, devolvendo só os campos de texto. */
export function identityFields(identity: OfficeIdentity): OfficeIdentity {
  const out = {} as OfficeIdentity;
  for (const key of OFFICE_IDENTITY_KEYS) out[key] = identity[key] ?? "";
  return out;
}

/** "Caxias do Sul - RS", "Caxias do Sul", "RS" ou "". */
export function cityState(identity: OfficeIdentity): string {
  return [identity.city, identity.state].filter(Boolean).join(" - ");
}

/** Endereço completo em uma linha (endereço + cidade/UF). */
export function fullAddress(identity: OfficeIdentity): string {
  return [identity.address, cityState(identity)].filter(Boolean).join(", ");
}
