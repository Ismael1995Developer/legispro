import { describe, expect, it } from "vitest";
import {
  signSupportToken,
  verifySupportToken,
  type SupportTokenPayload,
} from "./support-token";

const SECRET = "s".repeat(40);
const NOW = 1_800_000_000_000;
const base: SupportTokenPayload = {
  jti: "jti_abcdefghijklmnop",
  tenantSlug: "escritorio-x",
  masterEmail: "master@leadforge.test",
  iat: NOW / 1000,
  exp: NOW / 1000 + 60,
};

describe("token de entrada de suporte", () => {
  it("aceita token íntegro e dentro da validade", () => {
    const check = verifySupportToken(
      signSupportToken(base, SECRET),
      SECRET,
      NOW,
    );
    expect(check).toEqual({ ok: true, payload: base });
  });

  it("recusa assinatura de outro segredo e conteúdo adulterado", () => {
    const token = signSupportToken(base, SECRET);
    expect(verifySupportToken(token, "o".repeat(40), NOW)).toEqual({
      ok: false,
      reason: "signature",
    });
    const forged = signSupportToken({ ...base, tenantSlug: "outro" }, SECRET);
    const [, sig] = token.split(".");
    const [body] = forged.split(".");
    expect(verifySupportToken(`${body}.${sig}`, SECRET, NOW)).toEqual({
      ok: false,
      reason: "signature",
    });
  });

  it("recusa vencido, validade longa demais e formato inválido", () => {
    expect(
      verifySupportToken(signSupportToken(base, SECRET), SECRET, NOW + 61_000),
    ).toEqual({ ok: false, reason: "expired" });
    expect(
      verifySupportToken(
        signSupportToken({ ...base, exp: base.iat + 3600 }, SECRET),
        SECRET,
        NOW,
      ),
    ).toEqual({ ok: false, reason: "ttl" });
    expect(verifySupportToken("nada", SECRET, NOW).ok).toBe(false);
    expect(
      verifySupportToken(
        signSupportToken({ ...base, tenantSlug: "../x" }, SECRET),
        SECRET,
        NOW,
      ),
    ).toEqual({ ok: false, reason: "malformed" });
  });

  it("finalidade: só `demo` é aceita além de nenhuma (Feature-047.5)", () => {
    const demo = verifySupportToken(
      signSupportToken({ ...base, purpose: "demo" }, SECRET),
      SECRET,
      NOW,
    );
    expect(demo.ok && demo.payload.purpose).toBe("demo");
    expect(
      verifySupportToken(
        signSupportToken(
          { ...base, purpose: "admin" as unknown as "demo" },
          SECRET,
        ),
        SECRET,
        NOW,
      ),
    ).toEqual({ ok: false, reason: "malformed" });
  });
});
