/**
 * Feature-074 (LeadForge): lembrete OPCIONAL da data de nascimento.
 *
 * A data deixou de ser exigida para criar conta (a declaração de maioridade
 * continua obrigatória). O painel pode lembrar, no máximo 3 vezes, com 48 h
 * entre uma vez e outra:
 *
 * - começa 48 h depois do que vier por último: a conta ser criada ou esta
 *   mudança ser liberada (conta antiga). A liberação é o momento em que a
 *   migration da tabela terminou, no relógio do servidor;
 * - "Agora não", Esc ou fechar contam a exibição e esperam 48 h;
 * - "Prefiro não informar" encerra; salvar encerra; a LeadForge já conhecer a
 *   data encerra;
 * - perder o dia previsto não acumula exibições; nova sessão, troca de plano ou
 *   de escritório não reiniciam nada;
 * - só conta como exibido quando a janela ficou visível (recarregar ou falhar
 *   a renderização não gasta tentativa).
 *
 * Regra pura, relógio injetado. Nada aqui loga a data, a idade ou a resposta.
 */

export const PROMPT_INTERVAL_MS = 48 * 60 * 60 * 1000;
export const PROMPT_MAX_SHOWINGS = 3;
export const PROMPT_RESERVATION_MS = 2 * 60 * 1000;

export const PROMPT_CLOSED_REASONS = [
  "saved",
  "declined",
  "max",
  "known",
] as const;
export type PromptClosedReason = (typeof PROMPT_CLOSED_REASONS)[number];

export interface PromptState {
  eligibleFrom: Date;
  shownCount: number;
  lastShownAt: Date | null;
  deferredAt: Date | null;
  reservedUntil: Date | null;
  closedAt: Date | null;
}

export interface PromptSubject {
  kind: string;
  hasBirthDate: boolean;
  /** Sessão de suporte ou representação: nunca mostra. */
  support: boolean;
}

/** Primeiro momento elegível: 48 h depois da ativação ou da liberação. */
export function initialEligibleFrom(
  userCreatedAt: Date,
  releasedAt: Date,
): Date {
  const base = Math.max(userCreatedAt.getTime(), releasedAt.getTime());
  return new Date(base + PROMPT_INTERVAL_MS);
}

/** Próximo instante em que pode aparecer; `null` = não aparece mais. */
export function nextPromptAt(state: PromptState): Date | null {
  if (state.closedAt || state.shownCount >= PROMPT_MAX_SHOWINGS) return null;
  let at = state.eligibleFrom.getTime();
  for (const last of [state.lastShownAt, state.deferredAt]) {
    if (last) at = Math.max(at, last.getTime() + PROMPT_INTERVAL_MS);
  }
  return new Date(at);
}

/** Pode reservar agora? (A reserva atômica no banco repete estas condições.) */
export function promptDue(
  state: PromptState | null,
  subject: PromptSubject,
  now: Date,
): boolean {
  if (!state) return false;
  if (subject.kind !== "HUMAN" || subject.hasBirthDate || subject.support) {
    return false;
  }
  const next = nextPromptAt(state);
  if (!next || now.getTime() < next.getTime()) return false;
  return !state.reservedUntil || state.reservedUntil.getTime() <= now.getTime();
}

/**
 * Depois de "Agora não" (ou Esc/fechar): a 3ª exibição respondida assim
 * encerra com `max`.
 */
export function closeAfterDefer(shownCount: number): PromptClosedReason | null {
  return shownCount >= PROMPT_MAX_SHOWINGS ? "max" : null;
}
