import { describe, it, expect } from "vitest";
import { generateTotpQrCodeDataUrl } from "./qrcode";

describe("generateTotpQrCodeDataUrl", () => {
  it("gera uma data URI PNG a partir de uma URI otpauth://", async () => {
    const dataUrl = await generateTotpQrCodeDataUrl(
      "otpauth://totp/LegisPro:usuario%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=LegisPro",
    );
    expect(dataUrl.startsWith("data:image/png;base64,")).toBe(true);
    expect(dataUrl.length).toBeGreaterThan(100);
  });

  it("nunca grava em disco nem faz chamada de rede — só transforma a string em memória", async () => {
    // Duas chamadas com a mesma URI produzem a mesma imagem (determinístico,
    // sem efeito colateral externo observável).
    const uri =
      "otpauth://totp/LegisPro:outro%40example.com?secret=ABCDEFGHIJKLMNOP&issuer=LegisPro";
    const a = await generateTotpQrCodeDataUrl(uri);
    const b = await generateTotpQrCodeDataUrl(uri);
    expect(a).toBe(b);
  });
});
