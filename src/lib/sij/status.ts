/**
 * Status do SIJ para o Master da LeadForge (Feature-025, tela no master).
 *
 * O token é da PLATAFORMA e mora em variável de ambiente do Legispro
 * (`SIJ_API_TOKEN`) — nunca no banco. A LeadForge consulta este status pela
 * ponte (`x-platform-secret`) para mostrar se está configurado e se o SIJ
 * aceita o token, com uma consulta mínima (1 dia, 1 item). Nunca devolve
 * conteúdo de publicação nem o token.
 */
import { fetchSijCases, SijApiError } from "./client";
import { getPlatformSijConfig } from "./config";

export type SijStatus =
  | { configured: false; check: "not_configured" }
  | {
      configured: true;
      check: "ok" | "auth" | "rate_limit" | "upstream" | "bad_request";
      checkedAt: string;
      /** Total do dia consultado (só número). */
      sampleTotal: number | null;
    };

export async function checkSijStatus(
  now: Date = new Date(),
): Promise<SijStatus> {
  const config = getPlatformSijConfig();
  if (!config) return { configured: false, check: "not_configured" };
  const day = new Date(now.getTime() - 2 * 864e5).toISOString().slice(0, 10);
  const checkedAt = now.toISOString();
  try {
    const res = (await fetchSijCases(
      { dateFrom: day, dateTo: day, pageSize: 1 },
      config,
      { retryBaseMs: 200 },
    )) as { pagination?: { total?: number } };
    return {
      configured: true,
      check: "ok",
      checkedAt,
      sampleTotal:
        typeof res.pagination?.total === "number" ? res.pagination.total : null,
    };
  } catch (error) {
    const code = error instanceof SijApiError ? error.code : "UPSTREAM";
    const map = {
      AUTH: "auth",
      RATE_LIMIT: "rate_limit",
      UPSTREAM: "upstream",
      BAD_REQUEST: "bad_request",
    } as const;
    return {
      configured: true,
      check: map[code as keyof typeof map] ?? "upstream",
      checkedAt,
      sampleTotal: null,
    };
  }
}
