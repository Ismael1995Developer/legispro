import { describe, expect, it } from "vitest";
import { makeJpegHeader, makePng } from "@/lib/test-support/images";
import {
  checkLogoDimensions,
  fitInBox,
  imageSize,
  parseStoredLogo,
  toLogoAsset,
} from "./logo-image";

describe("imageSize", () => {
  it("lê largura e altura de PNG", () => {
    expect(imageSize(makePng(300, 100))).toEqual({ width: 300, height: 100 });
  });

  it("lê largura e altura de JPEG", () => {
    expect(imageSize(makeJpegHeader(640, 480))).toEqual({
      width: 640,
      height: 480,
    });
  });

  it("recusa o que não é PNG nem JPEG (SVG, HTML, executável)", () => {
    for (const text of [
      "<svg xmlns='http://www.w3.org/2000/svg'/>",
      "<html>",
      "MZ\x90\x00",
    ]) {
      expect(imageSize(Buffer.from(text))).toBeNull();
    }
  });
});

describe("checkLogoDimensions", () => {
  it("aceita logotipo horizontal, quadrado e vertical comuns", () => {
    expect(checkLogoDimensions({ width: 1200, height: 300 })).toBeNull();
    expect(checkLogoDimensions({ width: 500, height: 500 })).toBeNull();
    expect(checkLogoDimensions({ width: 300, height: 900 })).toBeNull();
  });

  it("recusa pequeno, grande, pixels demais e proporção extrema", () => {
    expect(checkLogoDimensions({ width: 20, height: 200 })).toBe("too-small");
    expect(checkLogoDimensions({ width: 5000, height: 100 })).toBe("too-large");
    expect(checkLogoDimensions({ width: 4000, height: 4000 })).toBe(
      "too-many-pixels",
    );
    expect(checkLogoDimensions({ width: 2000, height: 100 })).toBe("aspect");
  });
});

describe("fitInBox", () => {
  it("mantém a proporção em qualquer caixa", () => {
    for (const [w, h] of [
      [1200, 300],
      [500, 500],
      [300, 900],
    ]) {
      const box = fitInBox(w, h, 200, 46);
      expect(box.width / box.height).toBeCloseTo(w / h, 6);
      expect(box.width).toBeLessThanOrEqual(200 + 1e-9);
      expect(box.height).toBeLessThanOrEqual(46 + 1e-9);
    }
  });

  it("dimensão inválida vira caixa vazia", () => {
    expect(fitInBox(0, 10, 100, 100)).toEqual({ width: 0, height: 0 });
  });
});

describe("parseStoredLogo", () => {
  it("lê o JSON gravado e monta a data URL", () => {
    const stored = JSON.stringify({
      mime: "image/png",
      base64: "iVBORw0KGgo=",
      width: 10,
      height: 5,
    });
    const logo = parseStoredLogo(stored);
    expect(logo).not.toBeNull();
    expect(toLogoAsset(logo!).dataUrl).toBe(
      "data:image/png;base64,iVBORw0KGgo=",
    );
  });

  it("recusa tipo não permitido, base64 inválido e JSON quebrado", () => {
    expect(
      parseStoredLogo(
        JSON.stringify({
          mime: "image/svg+xml",
          base64: "AA==",
          width: 1,
          height: 1,
        }),
      ),
    ).toBeNull();
    expect(
      parseStoredLogo(
        JSON.stringify({
          mime: "image/png",
          base64: "<script>",
          width: 1,
          height: 1,
        }),
      ),
    ).toBeNull();
    expect(parseStoredLogo("{")).toBeNull();
    expect(parseStoredLogo(null)).toBeNull();
  });
});
