import { describe, expect, it } from "vitest";
import {
  bridgeSaysExempt,
  entitlementsAreExempt,
  payloadIsExempt,
} from "./billing-exempt";

describe("conta isenta", () => {
  it("reconhece a isenção gravada no escritório", () => {
    expect(
      entitlementsAreExempt({ modules: ["essencial"], billing: "exempt" }),
    ).toBe(true);
    expect(entitlementsAreExempt({ modules: ["essencial"] })).toBe(false);
    expect(entitlementsAreExempt(null)).toBe(false);
  });

  it("trata a resposta de isenção da LeadForge", () => {
    expect(bridgeSaysExempt({ status: 404, code: "ERROR" })).toBe(true);
    expect(bridgeSaysExempt({ status: 503, code: "UNREACHABLE" })).toBe(false);
    expect(payloadIsExempt({ subscription: { status: "isenta" } })).toBe(true);
    expect(payloadIsExempt({ subscription: { status: "active" } })).toBe(false);
    expect(payloadIsExempt({ subscription: null })).toBe(false);
  });
});
