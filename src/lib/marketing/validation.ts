import { z } from "zod";
import { MARKETING_CHANNELS } from "./channels";

const dateOnly = (message: string) =>
  z
    .string()
    .min(1, message)
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (use AAAA-MM-DD)");

const optStr = (max: number) =>
  z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    z.string().trim().max(max).optional(),
  );

export const createMarketingInvestmentSchema = z
  .object({
    channel: z.enum(MARKETING_CHANNELS),
    campaign: optStr(200),
    platform: optStr(60),
    startDate: dateOnly("Informe a data inicial"),
    endDate: dateOnly("Informe a data final"),
    amount: z.coerce
      .number()
      .positive("Informe um valor investido maior que zero"),
    notes: optStr(2000),
    externalCampaignId: optStr(120),
    externalAccountId: optStr(120),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "Data final não pode ser anterior à data inicial",
    path: ["endDate"],
  });

export const updateMarketingInvestmentSchema = createMarketingInvestmentSchema;

export type CreateMarketingInvestmentInput = z.infer<
  typeof createMarketingInvestmentSchema
>;
export type UpdateMarketingInvestmentInput = z.infer<
  typeof updateMarketingInvestmentSchema
>;

export const marketingInvestmentFiltersSchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  channel: z.enum(MARKETING_CHANNELS).optional(),
});
