/**
 * Origem da LeadForge + caminho relativo vindo da ponte. Só caminho que começa
 * com uma barra (nunca `//` nem URL absoluta) e que fica na mesma origem;
 * qualquer outra coisa cai na área do titular. Sem URL configurada, o botão some.
 */
export function contratarUrl(
  planoUrl: string | null,
  path: string | null,
): string | null {
  if (!planoUrl) return null;
  try {
    const base = new URL(planoUrl);
    if (!path || !path.startsWith("/") || path.startsWith("//")) {
      return planoUrl;
    }
    const target = new URL(path, base.origin);
    return target.origin === base.origin ? target.toString() : planoUrl;
  } catch {
    return null;
  }
}
