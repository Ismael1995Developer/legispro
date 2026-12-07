/**
 * Substituição simples de `{{variavel}}` por valores prontos — usada na
 * prévia do editor de modelos (valores de exemplo). A resolução de verdade
 * (cadastro, obrigatoriedade, emissão) fica no resolvedor central,
 * `document-variable-resolver.ts`.
 */

/**
 * Substitui `{{variavel}}` pelos valores em `data`. Variáveis sem valor são
 * mantidas como estão (para a pessoa perceber o que falta preencher).
 */
export function replaceVariables(
  text: string,
  data: Record<string, string>,
): string {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) => {
    const value = data[key];
    return value === undefined || value === null || value === ""
      ? match
      : value;
  });
}
