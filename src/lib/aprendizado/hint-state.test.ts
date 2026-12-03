import { describe, expect, it } from "vitest";
import { INITIAL_HINT, reduceHint, type HintState } from "./hint-state";

const engage = (enabled = true, understood = false) =>
  ({ type: "engage", enabled, understood }) as const;

describe("balão: abertura automática", () => {
  it("abre no primeiro hover/foco/interação", () => {
    expect(reduceHint(INITIAL_HINT, engage())).toEqual({
      open: true,
      autoShown: true,
    });
  });

  it("não abre sozinho com as orientações desligadas", () => {
    expect(reduceHint(INITIAL_HINT, engage(false))).toBe(INITIAL_HINT);
  });

  it("não abre sozinho depois do Entendi", () => {
    expect(reduceHint(INITIAL_HINT, engage(true, true))).toBe(INITIAL_HINT);
  });

  it("depois de fechado, não reabre sozinho (sem abrir repetidamente)", () => {
    let s: HintState = reduceHint(INITIAL_HINT, engage());
    s = reduceHint(s, { type: "close" });
    expect(s).toEqual({ open: false, autoShown: true });
    expect(reduceHint(s, engage())).toBe(s);
  });

  it("engajar com o balão já aberto não muda nada", () => {
    const open = reduceHint(INITIAL_HINT, engage());
    expect(reduceHint(open, engage())).toBe(open);
  });
});

describe("balão: abertura manual (teclado e toque)", () => {
  it("o ícone abre e fecha, mesmo desligado ou já entendido", () => {
    let s = reduceHint(INITIAL_HINT, { type: "toggle" });
    expect(s.open).toBe(true);
    s = reduceHint(s, { type: "toggle" });
    expect(s.open).toBe(false);
    // Aberto à mão conta como já mostrado: não reabre sozinho depois.
    expect(reduceHint(s, engage())).toBe(s);
  });

  it("Esc/clique fora (close) e Entendi fecham; fechar fechado é no-op", () => {
    const open = reduceHint(INITIAL_HINT, { type: "toggle" });
    expect(reduceHint(open, { type: "close" }).open).toBe(false);
    expect(reduceHint(open, { type: "understood" }).open).toBe(false);
    const closed = reduceHint(open, { type: "close" });
    expect(reduceHint(closed, { type: "close" })).toBe(closed);
  });
});
