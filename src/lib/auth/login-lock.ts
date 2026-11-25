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
