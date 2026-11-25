import { describe, expect, it } from "vitest";
import { isLoginLocked, nextLoginFailure } from "./login-lock";

describe("bloqueio de login", () => {
  it("trava exatamente na 3ª senha errada e não passa disso", () => {
    expect(nextLoginFailure(0)).toEqual({ count: 1, justLocked: false });
    expect(nextLoginFailure(1)).toEqual({ count: 2, justLocked: false });
    expect(nextLoginFailure(2)).toEqual({ count: 3, justLocked: true });
    expect(nextLoginFailure(3)).toEqual({ count: 3, justLocked: false });
  });

  it("trata contagem ausente ou inválida como zero", () => {
    expect(isLoginLocked(null)).toBe(false);
    expect(isLoginLocked(2)).toBe(false);
    expect(isLoginLocked(3)).toBe(true);
    expect(nextLoginFailure(Number.NaN).count).toBe(1);
  });
});
