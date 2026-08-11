import { z } from "zod";
import { REMINDER_TARGET_TYPES, REMINDER_STATUSES } from "./types";

const emptyToUndef = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optStr = (max: number) =>
  z.preprocess(emptyToUndef, z.string().trim().max(max).optional());

const optionalId = z.preprocess(
  (value) => (value == null || value === "" ? undefined : Number(value)),
  z.number().int().positive().optional(),
);

const isoDate = (message: string) =>
  z
    .string()
    .min(1, message)
    .refine((value) => !Number.isNaN(Date.parse(value)), "Data inválida");

export const createReminderSchema = z.object({
  targetType: z.enum(REMINDER_TARGET_TYPES),
  targetId: z.coerce.number().int().positive(),
  title: z.string().trim().min(2, "Informe um título").max(200),
  description: optStr(2000),
  assignedUserId: optionalId,
  dueAt: isoDate("Informe a data do lembrete"),
});

export const snoozeReminderSchema = z.object({
  snoozedUntil: isoDate("Informe a nova data"),
});

export const reminderFiltersSchema = z.object({
  assignedUserId: optionalId,
  status: z.enum(REMINDER_STATUSES).optional(),
  overdue: z.preprocess(
    (value) => (value === "true" ? true : value === "false" ? false : value),
    z.boolean().optional(),
  ),
  active: z.preprocess(
    (value) => (value === "true" ? true : value === "false" ? false : value),
    z.boolean().optional(),
  ),
  targetType: z.enum(REMINDER_TARGET_TYPES).optional(),
  targetId: optionalId,
});

export type CreateReminderInput = z.infer<typeof createReminderSchema>;
export type SnoozeReminderInput = z.infer<typeof snoozeReminderSchema>;
export type ReminderFiltersInput = z.infer<typeof reminderFiltersSchema>;
