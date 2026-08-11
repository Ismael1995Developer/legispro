import { z } from "zod";

const optStr = (max: number) =>
  z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    z.string().trim().max(max).optional(),
  );

export const createDepartmentSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do departamento").max(80),
  code: z
    .string()
    .trim()
    .min(2, "Informe um código")
    .max(30)
    .regex(/^[A-Z0-9_]+$/, "Use só letras maiúsculas, números e underscore"),
  description: optStr(500),
  managerId: z.coerce.number().int().positive().optional(),
  isActive: z.coerce.boolean().optional(),
});

export const updateDepartmentSchema = createDepartmentSchema;

export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>;
export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>;
