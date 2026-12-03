/**
 * Copia texto para a área de transferência. Devolve `true` só quando a cópia
 * foi feita; nunca lança. Usa a API assíncrona (exige HTTPS ou localhost) e,
 * se ela faltar ou for negada, o `execCommand("copy")` dos navegadores antigos
 * e de alguns celulares. Função de navegador: sem `window`, devolve `false`.
 */
export async function copyText(text: string): Promise<boolean> {
  if (typeof window === "undefined" || !text) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* negada ou indisponível: tenta o plano B */
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}
