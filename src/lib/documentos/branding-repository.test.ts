/**
 * Validação do logotipo enviado: tipo REAL pelos bytes, tamanho, dimensões e
 * decodificação. Banco e auditoria ficam de fora (mock) — aqui só a porta de
 * entrada do arquivo. Arquivos 100% sintéticos.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/audit", () => ({ recordAudit: vi.fn() }));

import {
  makeCorruptPng,
  makeJpegHeader,
  makePng,
  SYNTHETIC_JPEG_64x48,
} from "@/lib/test-support/images";
import {
  DocumentBrandingError,
  validateLogoBytes,
} from "./branding-repository";
import { LOGO_MAX_BYTES } from "./logo-image";

const bytes = (b: Buffer | string) =>
  new Uint8Array(typeof b === "string" ? Buffer.from(b) : b);

async function rejection(input: Uint8Array) {
  try {
    await validateLogoBytes(input);
  } catch (e) {
    expect(e).toBeInstanceOf(DocumentBrandingError);
    return e as DocumentBrandingError;
  }
  throw new Error("deveria ter recusado");
}

describe("validateLogoBytes — arquivos maliciosos ou inválidos", () => {
  it("SVG (mesmo com script) é recusado com 415", async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`;
    expect((await rejection(bytes(svg))).status).toBe(415);
  });

  it("HTML disfarçado de imagem é recusado com 415", async () => {
    expect(
      (await rejection(bytes("<!doctype html><img src=x onerror=alert(1)>")))
        .status,
    ).toBe(415);
  });

  it("executável (MZ) e PDF são recusados com 415", async () => {
    const exe = Buffer.alloc(256);
    exe.write("MZ", 0, "latin1");
    expect((await rejection(bytes(exe))).status).toBe(415);
    expect(
      (await rejection(bytes("%PDF-1.7\n1 0 obj<<>>endobj\n%%EOF"))).status,
    ).toBe(415);
  });

  it("arquivo vazio e acima de 1 MB são recusados (413 no excesso)", async () => {
    expect((await rejection(new Uint8Array())).status).toBe(400);
    const big = new Uint8Array(LOGO_MAX_BYTES + 1);
    big.set(makePng(100, 100));
    expect((await rejection(big)).status).toBe(413);
  });

  it("PNG com cabeçalho válido mas corpo corrompido é recusado", async () => {
    const e = await rejection(bytes(makeCorruptPng(200, 100)));
    expect(e.status).toBe(400);
  });

  it("JPEG só com cabeçalho (sem imagem decodificável) é recusado", async () => {
    await rejection(bytes(makeJpegHeader(640, 480)));
  });

  it("dimensões fora da faixa: minúsculo e proporção extrema", async () => {
    expect((await rejection(bytes(makePng(20, 20)))).message).toMatch(
      /pequen/i,
    );
    expect((await rejection(bytes(makePng(1800, 100)))).message).toMatch(
      /propor|estreit|larg/i,
    );
  });
});

describe("validateLogoBytes — logotipos válidos", () => {
  it.each([
    ["horizontal", 600, 200],
    ["quadrado", 300, 300],
    ["vertical", 150, 450],
  ])("PNG %s é aceito com as dimensões reais", async (_n, w, h) => {
    const png = makePng(w, h);
    const logo = await validateLogoBytes(bytes(png));
    expect(logo).toMatchObject({ mime: "image/png", width: w, height: h });
    expect(Buffer.from(logo.base64, "base64").equals(png)).toBe(true);
  });

  it("JPEG completo é aceito", async () => {
    const logo = await validateLogoBytes(bytes(SYNTHETIC_JPEG_64x48));
    expect(logo).toMatchObject({ mime: "image/jpeg", width: 64, height: 48 });
  });

  it("JPEG truncado (sem o fim) é recusado", async () => {
    const cut = SYNTHETIC_JPEG_64x48.subarray(
      0,
      SYNTHETIC_JPEG_64x48.length - 40,
    );
    await rejection(bytes(cut));
  });
});
