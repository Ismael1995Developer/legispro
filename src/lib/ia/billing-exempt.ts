/**
 * Conta isenta não tem assinatura nem fatura na LeadForge. A tela de
 * cobrança explica isso em vez de mostrar uma falha de carregamento.
 */

const EXEMPT_STATUS = new Set([
  "exempt",
  "isenta",
  "isento",
  "complimentary",
  "comped",
  "courtesy",
]);

const EXEMPT_CODE = new Set([
  "EXEMPT",
  "ISENTA",
  "ISENTO",
  "NO_SUBSCRIPTION",
  "NO_BILLING",
  "NOT_FOUND",
]);

export function entitlementsAreExempt(raw: unknown): boolean {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const record = raw as { billing?: unknown; exempt?: unknown };
  return record.billing === "exempt" || record.exempt === true;
}

export function bridgeSaysExempt(result: {
  status: number;
  code: string;
}): boolean {
  if (result.status === 404) return true;
  return EXEMPT_CODE.has(result.code);
}

export function payloadIsExempt(data: {
  exempt?: boolean;
  subscription?: { status?: string } | null;
}): boolean {
  if (data.exempt) return true;
  const status = data.subscription?.status?.trim().toLowerCase();
  return Boolean(status && EXEMPT_STATUS.has(status));
}
