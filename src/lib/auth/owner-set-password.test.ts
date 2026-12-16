import { describe, expect, it } from "vitest";
import {
  OWNER_SETPW_TTL_S,
  signOwnerSetPassword,
  verifyOwnerSetPassword,
} from "./owner-set-password";

const SECRET = "segredo-de-teste-feature-074-32-bytes-ou-mais";
const NOW = Date.UTC(2026, 11, 16, 13, 0, 0);

describe("marca de definir senha após a entrada pela LeadForge", () => {
  const value = signOwnerSetPassword(7, NOW, SECRET);

  it("vale para o mesmo usuário dentro de 15 min", () => {
    expect(verifyOwnerSetPassword(value, 7, NOW, SECRET)).toBe(true);
    expect(
      verifyOwnerSetPassword(
        value,
        7,
        NOW + (OWNER_SETPW_TTL_S - 1) * 1000,
        SECRET,
      ),
    ).toBe(true);
  });

  it("vence em 15 min", () => {
    expect(
      verifyOwnerSetPassword(value, 7, NOW + OWNER_SETPW_TTL_S * 1000, SECRET),
    ).toBe(false);
  });

  it("não vale para outro usuário nem com outro segredo", () => {
    expect(verifyOwnerSetPassword(value, 8, NOW, SECRET)).toBe(false);
    expect(verifyOwnerSetPassword(value, 7, NOW, `${SECRET}-outro`)).toBe(
      false,
    );
  });

  it("recusa marca adulterada, vazia ou com validade longa demais", () => {
    const [id, exp, sig] = value.split(".") as [string, string, string];
    expect(verifyOwnerSetPassword(`8.${exp}.${sig}`, 8, NOW, SECRET)).toBe(
      false,
    );
    expect(
      verifyOwnerSetPassword(
        `${id}.${Number(exp) + 60}.${sig}`,
        7,
        NOW,
        SECRET,
      ),
    ).toBe(false);
    expect(verifyOwnerSetPassword(undefined, 7, NOW, SECRET)).toBe(false);
    expect(verifyOwnerSetPassword("", 7, NOW, SECRET)).toBe(false);
    const far = signOwnerSetPassword(7, NOW + 3_600_000, SECRET);
    expect(verifyOwnerSetPassword(far, 7, NOW, SECRET)).toBe(false);
  });
});
