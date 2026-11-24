import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Feature-051 — o painel (/painel e filhas) nunca carrega o Turnstile: nenhum
 * arquivo das rotas ou dos componentes do painel importa o helper do widget,
 * o sync do CRM ou o hook comportamental (que dispara o widget).
 */

const SRC = path.resolve(__dirname, "..");
const PROIBIDOS = [
  "security/turnstile-client",
  "behavior-tracker/crm-sync",
  "useBehaviorIntelligence",
];

function files(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return files(full);
    return /\.(tsx?|jsx?)$/.test(e.name) && !/\.test\./.test(e.name)
      ? [full]
      : [];
  });
}

describe("painel sem Turnstile", () => {
  it("nenhum arquivo do painel importa o widget, o crm-sync ou o hook", () => {
    const culpados = [
      ...files(path.join(SRC, "app", "painel")),
      ...files(path.join(SRC, "components", "painel")),
    ].filter((f) => {
      const src = fs.readFileSync(f, "utf8");
      return PROIBIDOS.some((p) => src.includes(p));
    });
    expect(culpados.map((f) => path.relative(SRC, f))).toEqual([]);
  });
});
