import { describe, expect, it } from "vitest";
import {
  PERMISSION_ASK_AGAIN_MS,
  shouldRequestPermission,
} from "./permissions";

const now = 1_000_000_000_000;

describe("pedido de permissão do navegador", () => {
  it("pede no primeiro acesso e não insiste quando já foi concedida", () => {
    expect(
      shouldRequestPermission({ state: "prompt", lastAskedAt: null, now }),
    ).toBe(true);
    expect(
      shouldRequestPermission({ state: "granted", lastAskedAt: null, now }),
    ).toBe(false);
    expect(
      shouldRequestPermission({
        state: "unsupported",
        lastAskedAt: null,
        now,
      }),
    ).toBe(false);
  });

  it("pede de novo só depois do intervalo, para liberar o clima", () => {
    expect(
      shouldRequestPermission({
        state: "denied",
        lastAskedAt: now - PERMISSION_ASK_AGAIN_MS + 1,
        now,
      }),
    ).toBe(false);
    expect(
      shouldRequestPermission({
        state: "prompt",
        lastAskedAt: now - PERMISSION_ASK_AGAIN_MS,
        now,
      }),
    ).toBe(true);
  });
});
