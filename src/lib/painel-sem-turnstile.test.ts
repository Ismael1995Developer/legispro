import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Feature-051 — o painel não carrega o Turnstile do site público. A única
 * exceção é a tela de login, que mostra a verificação humana. O restante não
 * importa o widget, o sync do CRM nem o hook comportamental.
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
      const rel = path.relative(SRC, f).replaceAll("\\", "/");
      if (rel === "app/painel/login/LoginForm.tsx") {
        return (
          src.includes("behavior-tracker/crm-sync") ||
          src.includes("useBehaviorIntelligence")
        );
      }
      return PROIBIDOS.some((p) => src.includes(p));
    });
    expect(culpados.map((f) => path.relative(SRC, f))).toEqual([]);
  });
});
