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

export function lockBodyScroll(): string {
  if (typeof document === "undefined") return "";
  const previous = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  return previous;
}
