import {
  CalendarClock,
  ClipboardList,
  FileSignature,
  Handshake,
  KanbanSquare,
  LayoutDashboard,
  Newspaper,
  Scale,
  UserSquare2,
  Wallet,
} from "lucide-react";
import type { MODULES } from "./content";

type ModuleId = (typeof MODULES)[number]["id"];

/** Os mesmos ícones do menu do painel (`PanelNav`), para a landing reconhecer o sistema. */
export const MODULE_ICONS: Record<ModuleId, typeof Scale> = {
  dashboard: LayoutDashboard,
  monitoramento: Newspaper,
  processos: Scale,
  clientes: UserSquare2,
  acoes: KanbanSquare,
  agenda: CalendarClock,
  documentos: FileSignature,
  financeiro: Wallet,
  acordos: Handshake,
  atendimento: ClipboardList,
};

/** Caminho mostrado na barra do navegador da demonstração. */
export const MODULE_PATHS: Record<ModuleId, string> = {
  dashboard: "/painel/dashboard",
  monitoramento: "/painel/publicacoes",
  processos: "/painel/processos",
  clientes: "/painel/clientes",
  acoes: "/painel/acoes",
  agenda: "/painel/agenda",
  documentos: "/painel/documentos",
  financeiro: "/painel/financeiro",
  acordos: "/painel/acordos",
  atendimento: "/painel/atendimentos",
};
