import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { BRAND_COLORS } from "./brand";

/**
 * A paleta mora em `brand.ts`, mas o Tailwind (JS CommonJS) e as CSS
 * variables do `globals.css` precisam repetir os valores. Este teste falha
 * se alguma cópia se afastar da fonte única.
 */

const ROOT = resolve(__dirname, "../..");
const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const tailwind = require(resolve(ROOT, "tailwind.config.js")) as {
  theme: { extend: { colors: Record<string, Record<string, string>> } };
};
const colors = tailwind.theme.extend.colors;
const css = readFileSync(resolve(ROOT, "src/app/globals.css"), "utf8");
const manifest = JSON.parse(
  readFileSync(resolve(ROOT, "public/manifest.json"), "utf8"),
) as { theme_color: string; icons: { src: string }[] };

const up = (hex: string) => hex.toUpperCase();

/** `H S% L%` (formato das variables do shadcn) → `#RRGGBB`. */
function hslToHex(value: string): string {
  const [h, s, l] = value.replace(/%/g, "").split(/\s+/).map(Number) as [
    number,
    number,
    number,
  ];
  const sat = s / 100;
  const lig = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) =>
    lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return (
    "#" +
    [f(0), f(8), f(4)]
      .map((x) =>
        Math.round(x * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  ).toUpperCase();
}

/** Distância por canal: o HSL arredondado do CSS não volta ao hex exato. */
function perto(a: string, b: string, tolerancia = 4): boolean {
  const ch = (hex: string) =>
    [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [x, y] = [ch(a), ch(b)];
  return x.every((v, i) => Math.abs(v - y[i]) <= tolerancia);
}

function cssVar(name: string): string {
  const m = css.match(new RegExp(`--${name}:\\s*([^;]+);`));
  if (!m) throw new Error(`--${name} não encontrada no globals.css`);
  return m[1].replace(/\/\*.*\*\//, "").trim();
}

describe("paleta da marca: uma fonte só (src/config/brand.ts)", () => {
  it("Tailwind `primary` e `secondary` seguem BRAND_COLORS", () => {
    expect(up(colors.primary.DEFAULT)).toBe(BRAND_COLORS.navy);
    expect(up(colors.primary.hover)).toBe(BRAND_COLORS.navyHover);
    expect(up(colors.primary.dark)).toBe(BRAND_COLORS.navyDark);
    expect(up(colors.primary.light)).toBe(BRAND_COLORS.blue);
    expect(up(colors.secondary.DEFAULT)).toBe(BRAND_COLORS.gold);
    expect(up(colors.secondary.light)).toBe(BRAND_COLORS.goldLight);
    expect(up(colors.secondary.dark)).toBe(BRAND_COLORS.goldDark);
  });

  it("Tailwind `legis` é a paleta inteira", () => {
    const legis = colors.legis;
    expect(up(legis.navy)).toBe(BRAND_COLORS.navy);
    expect(up(legis["navy-hover"])).toBe(BRAND_COLORS.navyHover);
    expect(up(legis["navy-dark"])).toBe(BRAND_COLORS.navyDark);
    expect(up(legis.blue)).toBe(BRAND_COLORS.blue);
    expect(up(legis.gold)).toBe(BRAND_COLORS.gold);
    expect(up(legis["gold-light"])).toBe(BRAND_COLORS.goldLight);
    expect(up(legis["gold-dark"])).toBe(BRAND_COLORS.goldDark);
    expect(up(legis.green)).toBe(BRAND_COLORS.green);
    expect(up(legis.canvas)).toBe(BRAND_COLORS.canvas);
    expect(up(legis.ink)).toBe(BRAND_COLORS.ink);
    expect(up(legis.muted)).toBe(BRAND_COLORS.muted);
    expect(up(legis.mist)).toBe(BRAND_COLORS.mist);
  });

  it.each([
    ["primary", BRAND_COLORS.navy],
    ["secondary", BRAND_COLORS.gold],
    ["ring", BRAND_COLORS.goldDark],
    ["success", BRAND_COLORS.green],
    ["brand-primary", BRAND_COLORS.navy],
    ["brand-primary-hover", BRAND_COLORS.navyHover],
    ["brand-primary-active", BRAND_COLORS.navyDark],
  ])("CSS variable --%s corresponde a %s", (name, hex) => {
    const valor = hslToHex(cssVar(name));
    expect(perto(valor, hex), `--${name} = ${valor}, esperado ${hex}`).toBe(
      true,
    );
  });

  it("manifest: theme_color azul-marinho e ícones quadrados", () => {
    expect(up(manifest.theme_color)).toBe(BRAND_COLORS.navy);
    expect(manifest.icons.map((i) => i.src)).toEqual([
      "/brand/icons/icon-192.png",
      "/brand/icons/icon-512.png",
    ]);
  });
});
