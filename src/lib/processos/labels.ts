/**
 * Rótulos (PT-BR) e classes de cor para a UI do módulo de Processos.
 * Centralizado para não duplicar entre lista, ficha e formulário.
 */

import type { DeadlineStatus } from "./deadline-status";

export const AREA_LABELS: Record<string, string> = {
  civil: "Cível",
  trabalhista: "Trabalhista",
  penal: "Penal",
  previdenciario: "Previdenciário",
  familia: "Família",
  empresarial: "Empresarial",
  criminal: "Criminal",
  outros: "Outros",
};

export const PROCESS_STATUS_LABELS: Record<string, string> = {
  pre_protocolo: "Pré-processo",
  em_andamento: "Em andamento",
  suspenso: "Suspenso",
  arquivado: "Arquivado",
  finalizado: "Finalizado",
};

export const PROCESS_STATUS_CLASS: Record<string, string> = {
  pre_protocolo: "bg-rose-100 text-rose-700",
  em_andamento: "bg-blue-100 text-blue-700",
  suspenso: "bg-amber-100 text-amber-700",
  arquivado: "bg-gray-100 text-gray-600",
  finalizado: "bg-emerald-100 text-emerald-700",
};

export const PRIORITY_LABELS: Record<string, string> = {
  baixa: "Baixa",
  normal: "Normal",
  alta: "Alta",
  urgente: "Urgente",
};

export const PRIORITY_CLASS: Record<string, string> = {
  baixa: "text-gray-400",
  normal: "text-gray-600",
  alta: "text-amber-600",
  urgente: "text-red-600",
};

export const HEARING_STATUS_LABELS: Record<string, string> = {
  agendada: "Agendada",
  realizada: "Realizada",
  adiada: "Adiada",
  cancelada: "Cancelada",
};

export const HEARING_STATUS_CLASS: Record<string, string> = {
  agendada: "bg-blue-100 text-blue-700",
  realizada: "bg-emerald-100 text-emerald-700",
  adiada: "bg-amber-100 text-amber-700",
  cancelada: "bg-gray-100 text-gray-500",
};

export const DEADLINE_STATUS_META: Record<
  DeadlineStatus,
  { label: string; badge: string }
> = {
  concluido: { label: "Concluído", badge: "bg-gray-100 text-gray-500" },
  vencido: { label: "Vencido", badge: "bg-red-100 text-red-700" },
  urgente: { label: "Urgente", badge: "bg-orange-100 text-orange-700" },
  proximo: { label: "Próximo", badge: "bg-amber-100 text-amber-700" },
  no_prazo: { label: "No prazo", badge: "bg-emerald-100 text-emerald-700" },
};
