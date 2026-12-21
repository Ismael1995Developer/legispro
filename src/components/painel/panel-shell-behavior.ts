/** Breakpoint `lg` do Tailwind — sidebar fixa / drawer mobile. */
export const PANEL_LG_MIN_PX = 1024;

export function isPanelDesktopViewport(
  width: number = typeof window !== "undefined"
    ? window.innerWidth
    : PANEL_LG_MIN_PX,
): boolean {
  return width >= PANEL_LG_MIN_PX;
}

/** Restaura overflow do body (menu mobile). Aceita string vazia. */
export function restoreBodyOverflow(previousOverflow: string): void {
  if (typeof document === "undefined") return;
  document.body.style.overflow = previousOverflow;
}

/**
 * Hotfix de layout: há outro diálogo modal (`aria-modal="true"`) aberto além
 * de `own`? Pedidos que podem esperar (permissões do navegador) só aparecem
 * com a tela livre, em vez de empilhar um modal sobre o outro.
 */
export function hasOtherOpenModal(
  root: Pick<ParentNode, "querySelectorAll">,
  own: { contains(node: Element): boolean } | null = null,
): boolean {
  return Array.from(root.querySelectorAll('[aria-modal="true"]')).some(
    (el) => !own || !own.contains(el),
  );
}

/**
 * Feature-077: o popup dos dados cadastrais do titular está decidindo ou
 * aberto (marca `data-registration-prompt`). Lembretes opcionais (data de
 * nascimento) não abrem junto: um popup por vez, e ele tem prioridade.
 */
export function hasPriorityPrompt(
  root: Pick<ParentNode, "querySelector">,
): boolean {
  return root.querySelector("[data-registration-prompt]") !== null;
}

export function lockBodyScroll(): string {
  if (typeof document === "undefined") return "";
  const previous = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  return previous;
}
