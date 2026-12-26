/**
 * Release estável (27/11/2026): a landing não pode prometer o que a fonte de
 * dados não entrega. O SIJ (e o DJEN) entregam comunicações do Diário —
 * publicações, intimações, citações, distribuições —, não movimentações
 * processuais completas (docs/monitoramento-juridico/SIJ-API-MATRIX.md).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HERO_DEMO, MONITORING } from "./content";

const FILES = [
  "src/components/landing/content.ts",
  "src/components/landing/ModuleScreens.tsx",
  "src/components/landing/LandingSections.tsx",
  "src/components/landing/ModuleShowcase.tsx",
  "src/app/page.tsx",
  "src/components/landing/feature-pages.ts",
];

describe("promessas da landing × fonte real", () => {
  it("nenhum texto promete movimentações processuais", () => {
    const offenders = FILES.filter((file) =>
      /movimenta[çc]/i.test(readFileSync(file, "utf8")),
    );
    expect(offenders).toEqual([]);
  });

  it("o monitoramento fala em publicações, intimações e comunicações", () => {
    expect(MONITORING.subtitle).toMatch(/publicações/);
    expect(MONITORING.subtitle).toMatch(/intimações/);
    expect(MONITORING.subtitle).toMatch(/comunicações judiciais/);
    const labels = HERO_DEMO.stats.map((s) => s.label).join(" ");
    expect(labels).not.toMatch(/movimenta/i);
  });
});
