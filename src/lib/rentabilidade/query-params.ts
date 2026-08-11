import { z } from "zod";
import {
  resolveRentabilidadePeriod,
  type RentabilidadePeriodRange,
} from "./period";
import { MARKETING_CHANNELS } from "@/lib/marketing/channels";
import type { RentabilidadeFilters } from "./types";

const filtersSchema = z.object({
  kind: z.enum(["month", "quarter", "year", "custom"]).optional(),
  year: z.coerce.number().int().optional(),
  month: z.coerce.number().int().optional(),
  quarter: z.coerce.number().int().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  responsibleId: z.coerce.number().int().positive().optional(),
  area: z.string().optional(),
  clientId: z.coerce.number().int().positive().optional(),
  processId: z.coerce.number().int().positive().optional(),
  channel: z.enum(MARKETING_CHANNELS).optional(),
});

/** Lê período (mês/trimestre/ano/personalizado) + filtros adicionais da
 * querystring — usado por todos os endpoints de `/api/painel/rentabilidade`
 * para não repetir o parsing em cada rota. */
export function parseRentabilidadeQuery(
  url: URL,
):
  | { ok: true; range: RentabilidadePeriodRange; filters: RentabilidadeFilters }
  | { ok: false; error: string } {
  const raw = Object.fromEntries(url.searchParams.entries());
  const parsed = filtersSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: "Filtros inválidos" };
  }
  const { kind, year, month, quarter, from, to, ...rest } = parsed.data;
  const range = resolveRentabilidadePeriod({
    kind,
    year,
    month,
    quarter,
    from,
    to,
  });
  return {
    ok: true,
    range,
    filters: {
      responsibleId: rest.responsibleId,
      area: rest.area,
      clientId: rest.clientId,
      processId: rest.processId,
      channel: rest.channel,
    },
  };
}
