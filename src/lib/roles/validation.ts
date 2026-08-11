import { z } from "zod";
import {
  PERMISSION_ACTIONS,
  PERMISSION_SCOPES,
} from "@/lib/permissions/catalog";

const optStr = (max: number) =>
  z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    z.string().trim().max(max).optional(),
  );

const permissionGrantSchema = z.object({
  resource: z.string().min(1),
  action: z.enum(PERMISSION_ACTIONS),
  scope: z.enum(PERMISSION_SCOPES).default("ALL"),
});

export const createRoleSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do cargo").max(80),
  description: optStr(300),
  isActive: z.coerce.boolean().optional(),
  permissions: z.array(permissionGrantSchema).default([]),
});

export const updateRoleSchema = createRoleSchema;

export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
