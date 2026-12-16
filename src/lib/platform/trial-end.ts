/**
 * Feature-074 (LeadForge): fim do teste grátis do escritório.
 *
 * A LeadForge decide o teste e envia `trialEndsAt` (ISO) pela ponte; o
 * LegisPro só guarda e mostra ao titular "Teste até ... (horário de
 * Brasília)". Informativo: o acesso continua decidido por `access`.
 *
 * - ausente ou inválido → `undefined`: não muda nada (LeadForge antiga);
 * - `null` → apaga o aviso (já pagou ou nunca houve teste);
 * - ISO válido → grava.
 */

const SAO_PAULO = "America/Sao_Paulo";

export function parseTrialEndsAt(value: unknown): Date | null | undefined {
  if (value === null) return null;
  if (typeof value !== "string" || value.length > 40) return undefined;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? undefined : at;
}

/** "23/12/2026 às 10:00", no horário de Brasília. */
export function formatTrialEnd(at: Date): string {
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: SAO_PAULO,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("day")}/${get("month")}/${get("year")} às ${get("hour")}:${get("minute")}`;
}

/** Texto do aviso do titular. Puro; relógio injetado. */
export function trialEndNotice(
  endsAt: Date | null,
  now: Date,
): { tone: "active" | "ended"; text: string } | null {
  if (!endsAt) return null;
  const when = formatTrialEnd(endsAt);
  return endsAt.getTime() > now.getTime()
    ? {
        tone: "active",
        text: `Teste grátis até ${when} (horário de Brasília).`,
      }
    : {
        tone: "ended",
        text: `O teste grátis terminou em ${when} (horário de Brasília). Seus dados continuam guardados.`,
      };
}
