/**
 * Web Vitals reais do LegisPro (Feature-046.9).
 *
 * O navegador manda LCP, INP e CLS de cada visita (`useReportWebVitals`, no
 * layout raiz) para `POST /api/vitals`; aqui a amostra é validada e gravada,
 * e o p75 por página sai de uma consulta no Postgres (`percentile_cont`).
 *
 * Sem dado pessoal: só o caminho da página (sem query string, ids trocados
 * por `:id`), a métrica, o valor, a nota e o tipo de rede. Amostras com mais
 * de 30 dias são apagadas de vez em quando, na própria gravação.
 */
import { z } from "zod";
import { prisma } from "@/lib/prisma";

export const WEB_VITAL_METRICS = ["LCP", "INP", "CLS"] as const;
export const WEB_VITAL_RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Caminho sem query/âncora e com ids (números, cuids, uuids) agrupados. */
export function normalizeVitalPage(raw: string): string {
  const path = raw.split("?")[0].split("#")[0] || "/";
  return (
    path
      .split("/")
      .map((seg) =>
        /^\d+$/.test(seg) ||
        /^[a-z0-9]{20,}$/i.test(seg) ||
        /^[0-9a-f-]{32,36}$/i.test(seg)
          ? ":id"
          : seg,
      )
      .join("/")
      .slice(0, 200) || "/"
  );
}

export const webVitalSchema = z.object({
  metrica: z.enum(WEB_VITAL_METRICS),
  /** ms para LCP/INP; CLS × 1000. */
  valor: z.number().finite().min(0).max(120_000),
  nota: z.enum(["good", "needs-improvement", "poor"]).optional(),
  pagina: z.string().min(1).max(500).startsWith("/"),
  rede: z.string().max(20).optional(),
});

export type WebVitalInput = z.infer<typeof webVitalSchema>;

export async function recordWebVital(
  input: WebVitalInput,
  opts: { now?: Date; random?: () => number } = {},
): Promise<void> {
  const now = opts.now ?? new Date();
  await prisma.webVitalSample.create({
    data: {
      page: normalizeVitalPage(input.pagina),
      metric: input.metrica,
      value: input.valor,
      rating: input.nota ?? null,
      connection: input.rede ?? null,
      createdAt: now,
    },
  });
  // Limpeza ocasional (≈1 a cada 200 gravações): sem cron novo.
  if ((opts.random ?? Math.random)() < 0.005) {
    await pruneWebVitals(now);
  }
}

export async function pruneWebVitals(now: Date = new Date()): Promise<number> {
  const r = await prisma.webVitalSample.deleteMany({
    where: {
      createdAt: {
        lt: new Date(now.getTime() - WEB_VITAL_RETENTION_DAYS * DAY_MS),
      },
    },
  });
  return r.count;
}

export interface WebVitalP75Row {
  page: string;
  metric: string;
  p75: number;
  samples: number;
}

/** p75 por página e métrica nos últimos `days` dias (mais amostras primeiro). */
export async function webVitalsP75(
  days = 7,
  now: Date = new Date(),
): Promise<WebVitalP75Row[]> {
  const since = new Date(now.getTime() - days * DAY_MS);
  const rows = await prisma.$queryRaw<
    { page: string; metric: string; p75: number; samples: bigint }[]
  >`
    SELECT "page", "metric",
           percentile_cont(0.75) WITHIN GROUP (ORDER BY "value") AS "p75",
           count(*) AS "samples"
      FROM "WebVitalSample"
     WHERE "createdAt" >= ${since}
     GROUP BY "page", "metric"
     ORDER BY count(*) DESC, "page", "metric"
     LIMIT 300`;
  return rows.map((r) => ({
    page: r.page,
    metric: r.metric,
    p75: Math.round(Number(r.p75)),
    samples: Number(r.samples),
  }));
}
