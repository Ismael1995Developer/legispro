/**
 * URL enviada à Meta. Cai fora caminho de painel ou documento, e a query
 * perde CPF, CNPJ, e-mail, token e dado jurídico. O resto do evento segue.
 */

const SENSITIVE_KEY =
  /cpf|cnpj|e-?mail|token|senha|password|jwt|secret|documento|document|processo|oab|peticao|peca|arquivo|authorization/i;

function isBlockedPath(pathname: string): boolean {
  const path = pathname.toLowerCase();
  return (
    path === "/painel" ||
    path.startsWith("/painel/") ||
    path === "/documentos" ||
    path.startsWith("/documentos/")
  );
}

function isSensitiveValue(value: string): boolean {
  if (value.includes("@")) return true;
  if (/(cpf|cnpj|bearer|senha|password)/i.test(value)) return true;
  const digits = value.replace(/\D/g, "");
  return digits.length === 11 || digits.length === 14;
}

export function sanitizeMetaEventUrl(
  raw: string | null | undefined,
): string | undefined {
  if (!raw) return undefined;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return undefined;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
  if (isBlockedPath(url.pathname)) return undefined;

  const clean = new URLSearchParams();
  for (const [key, value] of url.searchParams) {
    if (SENSITIVE_KEY.test(key) || isSensitiveValue(value)) continue;
    if (value.length > 80) continue;
    clean.append(key, value);
  }
  url.search = clean.toString();
  url.hash = "";
  return url.toString();
}
