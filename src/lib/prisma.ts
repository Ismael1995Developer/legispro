import { PrismaClient } from "@prisma/client";

/** Marca as conexões deste processo para o cartão de capacidade contar o
 * pool sem precisar do socket do Docker. Não troca senha nem host. */
function tagDatabaseApplication(): void {
  const url = process.env.DATABASE_URL;
  if (!url || url.includes("application_name=")) return;
  const join = url.includes("?") ? "&" : "?";
  process.env.DATABASE_URL = `${url}${join}application_name=legispro`;
}

tagDatabaseApplication();
import {
  SLOW_QUERY_MS,
  shouldReportSlow,
  sqlTarget,
} from "@/lib/observability/slow-query";

// Singleton do Prisma para evitar múltiplas conexões em dev (hot reload).
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Feature-046.6: consulta acima de `SLOW_QUERY_MS` vira aviso no log
 * estruturado (pino), só com tabela + operação e o tempo — nunca o SQL
 * completo nem os parâmetros — e no máximo uma vez por minuto por
 * tabela+operação. Desligado nos testes e com `SLOW_QUERY_LOG=off`. O logger
 * é carregado na hora do aviso: o pino fica fora de quem só usa o Prisma.
 */
function createPrismaClient(): PrismaClient {
  const stdout = (
    process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"]
  ) as ("error" | "warn")[];
  const watchSlow =
    !process.env.VITEST && process.env.SLOW_QUERY_LOG?.trim() !== "off";
  if (!watchSlow) return new PrismaClient({ log: stdout });

  const client = new PrismaClient({
    log: [
      ...stdout.map((level) => ({ emit: "stdout" as const, level })),
      { emit: "event" as const, level: "query" as const },
    ],
  });
  client.$on("query", (event) => {
    if (event.duration < SLOW_QUERY_MS) return;
    const target = sqlTarget(event.query);
    if (!shouldReportSlow(target)) return;
    void import("@/lib/logging/logger")
      .then(({ createLogger }) =>
        createLogger({ scope: "db" }).warn("Consulta lenta", {
          target,
          ms: event.duration,
        }),
      )
      .catch(() => {});
  });
  // Mesmo tipo do cliente sem eventos: o resto do código não muda.
  return client as unknown as PrismaClient;
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export default prisma;
