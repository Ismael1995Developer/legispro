/**
 * Apresentação de limite × consumo (A5.7). Puro: sem React, sem banco. Os
 * componentes de `components/plano` só desenham o que sai daqui, então a
 * regra de "quando é aviso" e "como se escreve a unidade" fica num lugar.
 */
import type { LimitResource, LimitStatus } from "./limits";

export type UsageLevel = "unlimited" | "ok" | "warn" | "full" | "over";

/** Aviso a partir de 80% do teto. */
export const WARN_RATIO = 0.8;

export interface ResourceCopy {
  label: string;
  /** Unidade no plural, para "3 de 5 usuários". */
  unit: string;
  /** Verbo do que ainda cabe: "Sobram 2 usuários". */
  hint: string;
}

export const RESOURCE_COPY: Record<LimitResource, ResourceCopy> = {
  users: {
    label: "Usuários",
    unit: "usuários",
    hint: "Cada pessoa ativa ou convidada ocupa uma vaga.",
  },
  aiAgents: {
    label: "Agentes de IA",
    unit: "agentes",
    hint: "Agentes ativos e suspensos contam; revogados não.",
  },
  activeProcesses: {
    label: "Processos ativos",
    unit: "processos",
    hint: "Processos arquivados ou finalizados não contam.",
  },
  storage: {
    label: "Armazenamento",
    unit: "",
    hint: "Soma modelos e documentos gerados.",
  },
  djenOabs: {
    label: "OABs nas publicações",
    unit: "OABs",
    hint: "OABs com busca de publicações ligada.",
  },
  sijOabs: {
    label: "OABs no monitoramento jurídico",
    unit: "OABs",
    hint: "OABs pedidas, cadastradas ou ativas no monitoramento.",
  },
};

export function usageLevel(status: LimitStatus): UsageLevel {
  if (status.limit === null) return "unlimited";
  if (status.over) return "over";
  if (status.limit === 0 || status.used >= status.limit) return "full";
  return status.used / status.limit >= WARN_RATIO ? "warn" : "ok";
}

const UNITS = ["B", "KB", "MB", "GB", "TB"];

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  let value = bytes;
  let i = 0;
  while (value >= 1024 && i < UNITS.length - 1) {
    value /= 1024;
    i += 1;
  }
  const digits = value >= 100 || i === 0 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(digits).replace(".", ",")} ${UNITS[i]}`;
}

function amount(status: LimitStatus, value: number): string {
  return status.resource === "storage" ? formatBytes(value) : String(value);
}

/** "3 de 5 usuários", "1,2 GB de 2 GB", "4 processos (sem limite gravado)". */
export function usageText(status: LimitStatus): string {
  const unit = RESOURCE_COPY[status.resource].unit;
  const suffix = unit ? ` ${unit}` : "";
  if (status.limit === null) {
    return `${amount(status, status.used)}${suffix} em uso`;
  }
  return `${amount(status, status.used)} de ${amount(status, status.limit)}${suffix}`;
}

/** Linha de folga ou de excesso, sempre em texto (nunca só por cor). */
export function headroomText(status: LimitStatus): string {
  const level = usageLevel(status);
  if (level === "unlimited") return "Sem limite configurado para este recurso.";
  if (level === "over") {
    const excess = status.used - (status.limit ?? 0);
    return `${amount(status, excess)} acima do limite. Nada foi apagado, mas não é possível adicionar mais até liberar espaço ou ampliar o plano.`;
  }
  if (level === "full") {
    return "Limite atingido. Libere capacidade ou amplie o plano para adicionar mais.";
  }
  return `Ainda cabem ${amount(status, status.remaining ?? 0)}.`;
}

/** Percentual de 0 a 100 para a barra (limite 0 e excesso = 100). */
export function usagePercent(status: LimitStatus): number {
  if (status.limit === null) return 0;
  if (status.limit === 0) return 100;
  return Math.min(100, Math.round((status.used / status.limit) * 100));
}

export const LEVEL_LABEL: Record<UsageLevel, string> = {
  unlimited: "Sem limite",
  ok: "Dentro do limite",
  warn: "Perto do limite",
  full: "No limite",
  over: "Acima do limite",
};
