import { describe, expect, it } from "vitest";
import { privacyTimestamps } from "./privacy";

const now = new Date("2026-11-25T15:00:00Z");
const current = { lgpdConsent: false, marketingConsent: false };

describe("privacyTimestamps", () => {
  it("grava a data ao autorizar e apaga ao revogar", () => {
    expect(privacyTimestamps(current, { lgpdConsent: true }, now)).toEqual({
      lgpdConsentAt: now,
    });
    expect(
      privacyTimestamps(
        { lgpdConsent: true, marketingConsent: true },
        { marketingConsent: false },
        now,
      ),
    ).toEqual({ marketingConsentAt: null });
  });

  it("não mexe na data quando o valor não muda", () => {
    expect(privacyTimestamps(current, { lgpdConsent: false }, now)).toEqual({});
    expect(
      privacyTimestamps(current, { contactByEmail: true } as never, now),
    ).toEqual({});
  });
});
