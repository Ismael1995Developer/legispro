/**
 * Máscaras de digitação brasileiras (telefone com DDD e CEP), usadas no
 * cadastro de cliente e nos dados cadastrais do titular (Feature-077).
 * Só formatam o texto; a validação fica com quem recebe.
 */

/** "11999990000" → "(11) 99999-0000"; 10 dígitos → "(11) 3333-0000". */
export function maskPhone(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 10) {
    return d
      .replace(/(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{4})(\d{1,4})$/, "$1-$2");
  }
  return d
    .replace(/(\d{2})(\d)/, "($1) $2")
    .replace(/(\d{5})(\d{1,4})$/, "$1-$2");
}

/** "01001000" → "01001-000". */
export function maskCep(v: string): string {
  return v
    .replace(/\D/g, "")
    .slice(0, 8)
    .replace(/(\d{5})(\d{1,3})$/, "$1-$2");
}
