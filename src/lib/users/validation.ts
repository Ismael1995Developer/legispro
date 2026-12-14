import { z } from "zod";
import {
  PERMISSION_ACTIONS,
  PERMISSION_SCOPES,
} from "@/lib/permissions/catalog";
import {
  AGENT_SCOPES,
  isAgentGrantAllowed,
} from "@/lib/permissions/agent-policy";

const optStr = (max: number) =>
  z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    z.string().trim().max(max).optional(),
  );

export const USER_STATUSES = [
  "ACTIVE",
  "INACTIVE",
  "SUSPENDED",
  "INVITED",
] as const;

const desiredGrantSchema = z.object({
  resource: z.string().min(1),
  action: z.enum(PERMISSION_ACTIONS),
  granted: z.boolean(),
  scope: z.enum(PERMISSION_SCOPES).default("ALL"),
});

/** Estes dois esquemas são de PESSOA; agente de IA usa `agentSchema`. Outro
 * valor em `kind` é erro, para nunca virar uma conta com login por engano. */
export const createUserSchema = z.object({
  kind: z.literal("HUMAN").optional(),
  name: z.string().trim().min(2, "Informe o nome").max(120),
  email: z.string().trim().email("E-mail inválido"),
  phone: optStr(30),
  jobRoleId: z.coerce.number().int().positive().optional(),
  primaryDepartmentId: z.coerce.number().int().positive().optional(),
  additionalDepartmentIds: z
    .array(z.coerce.number().int().positive())
    .default([]),
  managerId: z.coerce.number().int().positive().optional(),
  bookable: z.coerce.boolean().optional(),
  adminNotes: optStr(2000),
  status: z.enum(USER_STATUSES).default("INVITED"),
  /** Vazio + status INVITED = senha temporária gerada pelo servidor
   * (Épico 36 — admin nunca precisa conhecer a senha real do funcionário). */
  password: optStr(200),
  permissions: z.array(desiredGrantSchema).default([]),
});

export const updateUserSchema = z.object({
  kind: z.literal("HUMAN").optional(),
  name: z.string().trim().min(2, "Informe o nome").max(120),
  email: z.string().trim().email("E-mail inválido"),
  phone: optStr(30),
  jobRoleId: z.coerce.number().int().positive().nullable().optional(),
  primaryDepartmentId: z.coerce.number().int().positive().nullable().optional(),
  additionalDepartmentIds: z
    .array(z.coerce.number().int().positive())
    .default([]),
  managerId: z.coerce.number().int().positive().nullable().optional(),
  bookable: z.coerce.boolean().optional(),
  adminNotes: optStr(2000),
  status: z.enum(USER_STATUSES),
  password: optStr(200),
  permissions: z.array(desiredGrantSchema).default([]),
});

/**
 * Agente de IA (`kind: "AI"`). Esquema estrito: e-mail, senha, cargo, gestor,
 * status e agenda não existem para agente, e mandar qualquer um deles é erro
 * (não é ignorado em silêncio). O que ele pode fazer está em
 * `permissions/agent-policy.ts`; aqui a permissão fora do teto já é recusada.
 */
const agentGrantSchema = z
  .object({
    resource: z.string().min(1),
    action: z.enum(PERMISSION_ACTIONS),
    scope: z.enum(AGENT_SCOPES, {
      message: "Alcance não permitido para agente de IA",
    }),
  })
  .strict()
  .refine((g) => isAgentGrantAllowed(g.resource, g.action, g.scope), {
    message: "Permissão não permitida para agente de IA",
  });

export const agentSchema = z
  .object({
    kind: z.literal("AI"),
    name: z.string().trim().min(2, "Informe o nome").max(120),
    adminNotes: optStr(2000),
    /** Departamentos autorizados; o primeiro é o principal. */
    departmentIds: z
      .array(z.coerce.number().int().positive())
      .min(1, "Escolha ao menos um departamento")
      .max(100)
      .refine((ids) => new Set(ids).size === ids.length, {
        message: "Departamento repetido",
      }),
    /** Só o que foi concedido. Lista vazia = nenhuma permissão. */
    permissions: z
      .array(agentGrantSchema)
      .max(200)
      .refine(
        (grants) =>
          new Set(grants.map((g) => `${g.resource}:${g.action}`)).size ===
          grants.length,
        { message: "Permissão repetida" },
      )
      .default([]),
  })
  .strict();

export const agentStatusSchema = z
  .object({ action: z.enum(["activate", "suspend", "revoke"]) })
  .strict();

export type AgentInput = z.infer<typeof agentSchema>;
export type AgentStatusAction = z.infer<typeof agentStatusSchema>["action"];

export const transferResponsibilitiesSchema = z.object({
  toUserId: z.coerce.number().int().positive(),
  items: z
    .array(
      z.enum([
        "actions",
        "processes",
        "deadlines",
        "hearings",
        "agreements",
        "attendances",
      ]),
    )
    .min(1, "Selecione ao menos um tipo de item para transferir"),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type TransferResponsibilitiesInput = z.infer<
  typeof transferResponsibilitiesSchema
>;
