/** Depois de 3 senhas erradas seguidas, só o código do e-mail libera. */
export const LOGIN_MAX_FAILURES = 3;

export function nextLoginFailure(currentCount: number): {
  count: number;
  justLocked: boolean;
} {
  const safe =
    Number.isFinite(currentCount) && currentCount > 0 ? currentCount : 0;
  const count = Math.min(safe + 1, LOGIN_MAX_FAILURES);
  return { count, justLocked: safe + 1 === LOGIN_MAX_FAILURES };
}

export function isLoginLocked(
  failedLoginCount: number | null | undefined,
): boolean {
  return (failedLoginCount ?? 0) >= LOGIN_MAX_FAILURES;
}

/*
 * SEC-005 (docs/reliability/SECURITY.md) — trava por CONTA + IP, em memória.
 *
 * Antes: 3 senhas erradas de QUALQUER lugar travavam a conta inteira no
 * banco (qualquer um bloqueava a conta de outra pessoa), e só conta
 * existente travava (a resposta "locked" revelava quem tem conta).
 * Agora: a chave é e-mail digitado + IP do cliente (SEC-004), existindo a
 * conta ou não. Quem errou de um IP precisa do código; o dono, de outro IP,
 * entra normalmente. A força bruta distribuída continua limitada pelo limite
 * por conta da rota (5 em 10 min).
 * Em memória por processo (réplica única); a Fase 6 leva para o Valkey.
 */
export const LOGIN_FAILURE_WINDOW_MS = 15 * 60_000;
export const LOGIN_LOCK_TTL_MS = 30 * 60_000;
const MAX_LOCK_KEYS = 50_000;

type LockEntry = { failures: number[]; lockedUntil: number | null };
const lockEntries = new Map<string, LockEntry>();

export function loginLockKey(email: string, clientIp: string): string {
  return `${email.trim().toLowerCase()}|${clientIp}`;
}

function liveEntry(key: string, now: number): LockEntry | null {
  const entry = lockEntries.get(key);
  if (!entry) return null;
  const failures = entry.failures.filter(
    (t) => now - t < LOGIN_FAILURE_WINDOW_MS,
  );
  const lockedUntil =
    entry.lockedUntil !== null && entry.lockedUntil > now
      ? entry.lockedUntil
      : null;
  if (failures.length === 0 && lockedUntil === null) {
    lockEntries.delete(key);
    return null;
  }
  return { failures, lockedUntil };
}

export function isLoginKeyLocked(key: string, now = Date.now()): boolean {
  return liveEntry(key, now)?.lockedUntil != null;
}

/** Registra uma senha errada. `justLocked` só na tentativa que trava. */
export function registerLoginFailure(
  key: string,
  now = Date.now(),
): { locked: boolean; justLocked: boolean } {
  const entry = liveEntry(key, now) ?? { failures: [], lockedUntil: null };
  const wasLocked = entry.lockedUntil !== null;
  entry.failures.push(now);
  if (!wasLocked && entry.failures.length >= LOGIN_MAX_FAILURES) {
    entry.lockedUntil = now + LOGIN_LOCK_TTL_MS;
  }
  lockEntries.delete(key);
  lockEntries.set(key, entry);
  if (lockEntries.size > MAX_LOCK_KEYS) {
    for (const k of lockEntries.keys()) {
      if (lockEntries.size <= MAX_LOCK_KEYS) break;
      lockEntries.delete(k);
    }
  }
  const locked = entry.lockedUntil !== null;
  return { locked, justLocked: locked && !wasLocked };
}

/** Login completo (com código, quando travado): zera a chave. */
export function clearLoginFailures(key: string): void {
  lockEntries.delete(key);
}

/** Só testes. */
export function resetLoginLocksForTests(): void {
  lockEntries.clear();
}
