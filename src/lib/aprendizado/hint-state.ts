/**
 * Guia Inteligente — máquina de estados do balão (lógica pura, sem DOM).
 *
 * O componente só traduz eventos do navegador (mouse, foco, toque, teclado)
 * nestes eventos e desenha o estado. Assim a regra de "abrir sozinho uma vez,
 * nunca repetidamente, nunca depois do Entendi" fica testável.
 *
 * - Abertura AUTOMÁTICA (hover, foco ou interação pertinente): só com as
 *   orientações ativadas, orientação ainda não entendida e ainda não aberta
 *   automaticamente nesta sessão de tela. Depois de fechada, não reabre sozinha.
 * - Abertura MANUAL (clique/toque/Enter/Espaço no ícone): sempre vale, mesmo
 *   com as orientações desativadas ou já entendidas ("consultar de novo").
 * - Nunca bloqueia: não há estado "modal"; Esc e clique fora fecham.
 */

export interface HintState {
  open: boolean;
  /** Já abriu sozinho nesta sessão de tela (não abre sozinho de novo). */
  autoShown: boolean;
}

export const INITIAL_HINT: HintState = { open: false, autoShown: false };

export type HintEvent =
  /** Hover, foco ou interação pertinente na área da orientação. */
  | { type: "engage"; enabled: boolean; understood: boolean }
  /** Clique/toque/Enter/Espaço no ícone. */
  | { type: "toggle" }
  | { type: "close" }
  /** "Entendi": fecha e não reapresenta. */
  | { type: "understood" };

export function reduceHint(state: HintState, event: HintEvent): HintState {
  switch (event.type) {
    case "engage":
      if (state.open || state.autoShown) return state;
      if (!event.enabled || event.understood) return state;
      return { open: true, autoShown: true };
    case "toggle":
      return { open: !state.open, autoShown: state.autoShown || !state.open };
    case "close":
    case "understood":
      return state.open ? { ...state, open: false } : state;
  }
}
