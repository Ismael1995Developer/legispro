/**
 * Hotfix PR 1A — o que o script de backfill imprime nunca leva credencial:
 * usuário e senha de URL de conexão e parâmetros `password=` viram `***`.
 */
export function sanitizeForLog(text: string): string {
  return text
    .replace(/(\w+:\/\/)[^@\s/]*@/g, "$1***@")
    .replace(/(password|senha|pwd)=([^&\s]+)/gi, "$1=***");
}

/** Argumentos aceitos pelo script; qualquer outro é recusado. */
export function parseBackfillArgs(args: readonly string[]): {
  apply: boolean;
  confirmed: string | undefined;
  tenantIds: string[] | undefined;
} {
  const known = /^--(aplicar|confirmar=.+|escritorio=.+)$/;
  const unknown = args.filter((a) => !known.test(a));
  if (unknown.length > 0) {
    throw new Error(
      `Argumento desconhecido: ${unknown.map(sanitizeForLog).join(" ")}. Use --aplicar, --confirmar=<banco>, --escritorio=<id>.`,
    );
  }
  const value = (prefix: string) =>
    args.find((a) => a.startsWith(prefix))?.slice(prefix.length);
  const tenantIds = value("--escritorio=")?.split(",").filter(Boolean);
  return {
    apply: args.includes("--aplicar"),
    confirmed: value("--confirmar="),
    tenantIds: tenantIds?.length ? tenantIds : undefined,
  };
}
