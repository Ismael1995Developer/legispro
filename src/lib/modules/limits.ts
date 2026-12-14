/**
 * A5.6 — ponto único para consultar limites comerciais do escritório.
 *
 * A LeadForge é a fonte dos números (a ponte grava `Tenant.entitlements`);
 * aqui o LegisPro só LÊ o que foi gravado: nenhum preço nem limite fixo.
 * Limite efetivo = o que a ponte enviou (plano + extras ativos e pagos).
 *
 * Este módulo reúne, sem duplicar regra:
 *   - a matriz de recursos (unidade, onde é aplicado);
 *   - o limite efetivo, o consumo e a folga de cada recurso;
 *   - a mensagem de limite atingido.
 * A APLICAÇÃO continua nas funções transacionais de `quotas.ts` e nos
 * repositórios de OAB (DJEN/SIJ); este arquivo não grava nada.
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { HUMAN_ONLY } from "@/lib/permissions/agent-policy";
import {
  aiAgentLimit,
  djenOabLimit,
  hasFeature,
  planQuota,
  sijPlanLimits,
  type PlanQuotaKey,
} from "./entitlements";
import {
  BYTES_PER_GB,
  INACTIVE_PROCESS,
  SEAT_FREE_USER_STATUSES,
  countAgentSeats,
  usedStorageBytes,
} from "./quotas";
import { limitReachedMessage } from "./limit-messages";

export { limitReachedMessage };

type Db = PrismaClient | Prisma.TransactionClient;

import type { LimitResource } from "./limit-messages";
export type { LimitResource };

export type LimitUnit = "usuários" | "agentes" | "processos" | "bytes" | "OABs";

export interface LimitRule {
  resource: LimitResource;
  unit: LimitUnit;
  /** Chave em `entitlements.limits` enviada pela ponte. */
  bridgeKey: string;
  /** Onde a regra é aplicada no servidor. */
  enforcedAt: string;
  /** O que acontece com tenant sem plano gravado (`entitlements` nulo). */
  legacyWithoutPlan:
    "sem teto" | "teto legado" | "mínimo incluso" | "desligado";
}

export const LIMIT_RULES: Record<LimitResource, LimitRule> = {
  users: {
    resource: "users",
    unit: "usuários",
    bridgeKey: "users",
    enforcedAt: "users/repository (createUser, updateUser) · assertUserSeat",
    legacyWithoutPlan: "sem teto",
  },
  aiAgents: {
    resource: "aiAgents",
    unit: "agentes",
    bridgeKey: "aiAgents",
    enforcedAt: "users/agents (createAgent) · assertAgentSeat",
    legacyWithoutPlan: "desligado",
  },
  activeProcesses: {
    resource: "activeProcesses",
    unit: "processos",
    bridgeKey: "activeProcesses",
    enforcedAt:
      "processos/process-repository (create, desarquivar), contratos, importação · assertActiveProcessSlot",
    legacyWithoutPlan: "sem teto",
  },
  storage: {
    resource: "storage",
    unit: "bytes",
    bridgeKey: "storageGb",
    enforcedAt:
      "documentos/template-repository e document-repository · withStorageReservation",
    legacyWithoutPlan: "sem teto",
  },
  djenOabs: {
    resource: "djenOabs",
    unit: "OABs",
    bridgeKey: "djenOabs",
    enforcedAt: "sij/monitored-oab (liga DJEN, cadastro em lote)",
    legacyWithoutPlan: "teto legado",
  },
  sijOabs: {
    resource: "sijOabs",
    unit: "OABs",
    bridgeKey: "sijOabs",
    enforcedAt: "sij/activation (pedido de ativação)",
    legacyWithoutPlan: "mínimo incluso",
  },
};

export interface LimitStatus {
  resource: LimitResource;
  unit: LimitUnit;
  /** `null` = escritório sem plano gravado (legado), sem teto. */
  limit: number | null;
  used: number;
  /** `null` quando não há teto. Nunca negativo. */
  remaining: number | null;
  /** O consumo já passou do teto (downgrade, extra vencido). */
  over: boolean;
  /** Não cabe mais nenhum: criar/ativar é recusado. */
  blocked: boolean;
}

function status(
  resource: LimitResource,
  limit: number | null,
  used: number,
): LimitStatus {
  const remaining = limit === null ? null : Math.max(0, limit - used);
  return {
    resource,
    unit: LIMIT_RULES[resource].unit,
    limit,
    used,
    remaining,
    over: limit !== null && used > limit,
    blocked: limit !== null && used >= limit,
  };
}

/**
 * Limite efetivo de uma cota numérica a partir do JSON da ponte.
 * `null` só para tenant sem plano gravado.
 */
export function effectiveQuota(
  entitlements: unknown,
  key: PlanQuotaKey,
): number | null {
  return planQuota(entitlements, key);
}

/**
 * Foto de limite × consumo de um escritório. Só leitura: serve ao painel
 * Plano e ao diagnóstico de excedentes. Consumo usa as MESMAS regras de
 * contagem de `quotas.ts` (vaga, processo ativo, bytes).
 */
export async function tenantLimitStatus(
  tenantId: string,
  db: Db = prisma,
): Promise<LimitStatus[]> {
  const tenant = await db.tenant.findUnique({
    where: { id: tenantId },
    select: { entitlements: true },
  });
  if (!tenant) return [];
  const raw = tenant.entitlements ?? null;

  const [users, agents, processes, storageBytes, djen, sij] = await Promise.all(
    [
      db.tenantMembership.count({
        where: {
          tenantId,
          active: true,
          user: { ...HUMAN_ONLY, status: { notIn: SEAT_FREE_USER_STATUSES } },
        },
      }),
      countAgentSeats(tenantId, db),
      db.process.count({
        where: { tenantId, status: { notIn: INACTIVE_PROCESS } },
      }),
      usedStorageBytes(tenantId, db),
      db.monitoredOab.count({ where: { tenantId, djenEnabled: true } }),
      db.monitoredOab.count({
        where: {
          tenantId,
          sijStatus: { in: ["REQUESTED", "REGISTERED", "ACTIVE"] },
        },
      }),
    ],
  );

  const storageGb = planQuota(raw, "storageGb");
  const out: LimitStatus[] = [
    status("users", planQuota(raw, "users"), users),
    // Só aparece para quem contratou ou ainda tem agente cadastrado.
    ...(hasFeature(raw, "ai_connect") || agents > 0
      ? [status("aiAgents", aiAgentLimit(raw), agents)]
      : []),
    status("activeProcesses", planQuota(raw, "activeProcesses"), processes),
    status(
      "storage",
      storageGb === null ? null : storageGb * BYTES_PER_GB,
      storageBytes,
    ),
    status("djenOabs", djenOabLimit(raw), djen),
    status("sijOabs", sijPlanLimits(raw).oabs, sij),
  ];
  return out;
}
