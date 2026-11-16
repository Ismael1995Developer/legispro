import { describe, expect, it } from "vitest";
import {
  OWNER_TOKEN_MAX_TTL_S,
  signOwnerToken,
  verifyOwnerToken,
  type OwnerTokenPayload,
} from "./owner-token";
import { signSupportToken } from "./support-token";

const SECRET = "s".repeat(40);
const NOW = 1_800_000_000_000;
const base: OwnerTokenPayload = {
  aud: "owner",
  jti: "jti_abcdefghijklmnopqrst",
  tenantSlug: "org-abc123",
  userEmail: "dona@escritorio.test",
  iat: NOW / 1000,
  exp: NOW / 1000 + 300,
};

describe("token de entrada do titular (033.D2)", () => {
  it("aceita token íntegro, dentro dos 5 minutos", () => {
    expect(OWNER_TOKEN_MAX_TTL_S).toBe(300);
    expect(verifyOwnerToken(signOwnerToken(base, SECRET), SECRET, NOW)).toEqual(
      {
        ok: true,
        payload: base,
      },
    );
  });

  it("recusa outro segredo e conteúdo adulterado (usuário ou escritório trocados)", () => {
    const token = signOwnerToken(base, SECRET);
    expect(verifyOwnerToken(token, "o".repeat(40), NOW)).toEqual({
      ok: false,
      reason: "signature",
    });
    const [, sig] = token.split(".");
    for (const forged of [
      { ...base, userEmail: "outra@escritorio.test" },
      { ...base, tenantSlug: "org-outro" },
    ]) {
      const [body] = signOwnerToken(forged, SECRET).split(".");
      expect(verifyOwnerToken(`${body}.${sig}`, SECRET, NOW)).toEqual({
        ok: false,
        reason: "signature",
      });
    }
  });

  it("recusa expirado e validade acima de 5 minutos", () => {
    expect(
      verifyOwnerToken(signOwnerToken(base, SECRET), SECRET, NOW + 301_000),
    ).toEqual({ ok: false, reason: "expired" });
    const long = { ...base, exp: base.iat + 301 };
    expect(verifyOwnerToken(signOwnerToken(long, SECRET), SECRET, NOW)).toEqual(
      {
        ok: false,
        reason: "ttl",
      },
    );
  });

  it("token de suporte do Master não vale como de titular", () => {
    const support = signSupportToken(
      {
        jti: base.jti,
        tenantSlug: base.tenantSlug,
        masterEmail: base.userEmail,
        iat: base.iat,
        exp: base.exp - 240,
      },
      SECRET,
    );
    expect(verifyOwnerToken(support, SECRET, NOW).ok).toBe(false);
  });

  it("recusa lixo, partes faltando e aud errado", () => {
    for (const bad of ["", "a", "a.b.c", "x".repeat(3000)]) {
      expect(verifyOwnerToken(bad, SECRET, NOW).ok).toBe(false);
    }
    const wrongAud = signOwnerToken(
      { ...base, aud: "support" as never },
      SECRET,
    );
    expect(verifyOwnerToken(wrongAud, SECRET, NOW)).toEqual({
      ok: false,
      reason: "malformed",
    });
  });
});
