/**
 * Cartões da grade de Configurações do painel (ordem do desenho do dono).
 * Módulo sem "use client": a página (servidor) e os testes leem daqui.
 *
 * - `pagina`: já tem rota própria (`/painel/configuracoes/<slug>`).
 * - `secao`: o editor abre em `/painel/configuracoes/<slug>` pela rota dinâmica.
 * - `breve`: ainda não existe; o cartão aparece desabilitado ("Em breve").
 */
import {
  Blocks,
  Briefcase,
  CalendarClock,
  Columns3,
  CreditCard,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Handshake,
  Inbox,
  LayoutDashboard,
  Megaphone,
  MessageCircle,
  Plug,
  Scale,
  Stamp,
  Tag,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { OptionKind } from "./options";

/** Tons suaves do círculo do ícone. Sem vermelho (regras do globals.css). */
export const SETTINGS_TONES = {
  emerald: "bg-emerald-50 text-emerald-700",
  amber: "bg-amber-50 text-amber-700",
  sky: "bg-sky-50 text-sky-700",
  violet: "bg-violet-50 text-violet-700",
  rose: "bg-rose-50 text-rose-700",
  indigo: "bg-indigo-50 text-indigo-700",
  teal: "bg-teal-50 text-teal-700",
} as const;

export type SettingsTone = keyof typeof SETTINGS_TONES;

export type SettingsKind = "pagina" | "secao" | "breve";

export type SettingsSectionId =
  | "areas"
  | "tipos-documento"
  | "tags"
  | "etapas-acoes"
  | "fluxos-por-area"
  | "categorias-financeiras"
  | "formas-pagamento"
  | "painel-inicial"
  | "publicacoes"
  | "sij"
  | "google-agenda"
  | "meta-ads";

export interface SettingsItem {
  slug: string;
  titulo: string;
  icone: LucideIcon;
  tom: SettingsTone;
  kind: SettingsKind;
}

/** Slug → lista de opções (`lib/config/options.ts`). */
export const OPTION_SLUGS: Readonly<Record<string, OptionKind>> = {
  areas: "area",
  "tipos-documento": "document_type",
  "categorias-financeiras": "financial_category",
  "formas-pagamento": "payment_method",
};

export const SETTINGS_ITEMS: readonly SettingsItem[] = [
  {
    slug: "importacao-exportacao",
    titulo: "Importação e exportação",
    icone: FileSpreadsheet,
    tom: "emerald",
    kind: "pagina",
  },
  {
    slug: "parceiros",
    titulo: "Gestão de parceiros",
    icone: Handshake,
    tom: "amber",
    kind: "pagina",
  },
  {
    slug: "areas",
    titulo: "Áreas de atuação",
    icone: Briefcase,
    tom: "sky",
    kind: "secao",
  },
  {
    slug: "tipos-documento",
    titulo: "Tipos de documento",
    icone: FileText,
    tom: "violet",
    kind: "secao",
  },
  // Logotipo, timbrado, rodapé, marca-d'água e margens dos documentos.
  {
    slug: "identidade-documentos",
    titulo: "Documentos e identidade visual",
    icone: Stamp,
    tom: "teal",
    kind: "pagina",
  },
  {
    slug: "tags",
    titulo: "Tags de processos",
    icone: Tag,
    tom: "rose",
    kind: "secao",
  },
  {
    slug: "etapas-acoes",
    titulo: "Etapas das ações",
    icone: Columns3,
    tom: "indigo",
    kind: "secao",
  },
  {
    slug: "fluxos-por-area",
    titulo: "Fluxos por área",
    icone: Columns3,
    tom: "indigo",
    kind: "secao",
  },
  {
    slug: "categorias-financeiras",
    titulo: "Categorias financeiras",
    icone: Wallet,
    tom: "amber",
    kind: "secao",
  },
  {
    slug: "formas-pagamento",
    titulo: "Formas de pagamento",
    icone: CreditCard,
    tom: "teal",
    kind: "secao",
  },
  {
    slug: "painel-inicial",
    titulo: "Painel inicial",
    icone: LayoutDashboard,
    tom: "sky",
    kind: "secao",
  },
  {
    slug: "publicacoes",
    titulo: "OABs e publicações judiciais",
    icone: Scale,
    tom: "emerald",
    kind: "secao",
  },
  {
    slug: "sij",
    titulo: "Monitoramento jurídico",
    icone: Inbox,
    tom: "indigo",
    kind: "secao",
  },
  {
    slug: "integracoes",
    titulo: "Integrações",
    icone: Plug,
    tom: "violet",
    kind: "pagina",
  },
  {
    slug: "marketplace",
    titulo: "Marketplace",
    icone: Blocks,
    tom: "indigo",
    kind: "pagina",
  },
  // Guia Inteligente: pessoal (a página abre para qualquer usuário logado).
  {
    slug: "aprendizado",
    titulo: "Aprendizado",
    icone: GraduationCap,
    tom: "teal",
    kind: "pagina",
  },
];

/**
 * Estrutura comercial dos módulos, a mesma da Gestão de Módulos da LeadForge.
 * Os ícones ficam dentro do cartão Marketplace. Não são seções próprias.
 */
export const MARKETPLACE_MODULES: readonly SettingsItem[] = [
  {
    slug: "mod-essencial",
    titulo: "Essencial",
    icone: LayoutDashboard,
    tom: "sky",
    kind: "breve",
  },
  {
    slug: "mod-processos",
    titulo: "Processos",
    icone: Scale,
    tom: "emerald",
    kind: "breve",
  },
  {
    slug: "mod-documentos",
    titulo: "Documentos",
    icone: FileText,
    tom: "violet",
    kind: "breve",
  },
  {
    slug: "mod-honorarios",
    titulo: "Honorários",
    icone: Wallet,
    tom: "amber",
    kind: "breve",
  },
  {
    slug: "mod-sij",
    titulo: "Monitoramento jurídico",
    icone: Inbox,
    tom: "indigo",
    kind: "breve",
  },
];

/** Google Agenda, WhatsApp e Meta Ads — só dentro de Integrações. */
export const INTEGRATION_ITEMS: readonly SettingsItem[] = [
  {
    slug: "google-agenda",
    titulo: "Google Agenda",
    icone: CalendarClock,
    tom: "violet",
    kind: "secao",
  },
  {
    slug: "whatsapp",
    titulo: "WhatsApp",
    icone: MessageCircle,
    tom: "emerald",
    kind: "breve",
  },
  {
    slug: "meta-ads",
    titulo: "Meta Ads",
    icone: Megaphone,
    tom: "indigo",
    kind: "breve",
  },
];

const ALL_SETTINGS_ITEMS = [...SETTINGS_ITEMS, ...INTEGRATION_ITEMS];

/** Slugs que a rota dinâmica atende (o resto é 404). */
export function sectionSlugs(): string[] {
  return ALL_SETTINGS_ITEMS.filter((item) => item.kind === "secao").map(
    (item) => item.slug,
  );
}

export function findSettingsItem(slug: string): SettingsItem | undefined {
  return ALL_SETTINGS_ITEMS.find((item) => item.slug === slug);
}
