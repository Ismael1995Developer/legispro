import { describe, expect, it } from "vitest";
import {
  DEFAULT_PAYMENT_METHODS,
  paymentDefaultsToSeed,
} from "./payment-defaults";

describe("kit de formas de pagamento", () => {
  it("traz as seis formas, sem valor repetido", () => {
    const values = DEFAULT_PAYMENT_METHODS.map((item) => item.value);
    expect(values).toEqual([
      "pix",
      "transferencia",
      "dinheiro",
      "boleto",
      "cartao",
      "cheque",
    ]);
    expect(new Set(values).size).toBe(values.length);
  });

  it("só entrega o kit quando o escritório ainda não tem forma", () => {
    expect(paymentDefaultsToSeed(0)).toHaveLength(6);
    expect(paymentDefaultsToSeed(1)).toEqual([]);
  });
});
