import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

/**
 * DECOUPLE-12 (docs/legispro/decoupling/KARINE_SITE_REMOVAL_REPORT.md) —
 * guarda de regressão: nenhum arquivo do runtime real do LegisPro
 * (src/app/**, o que efetivamente vira páginas/rotas) pode voltar a conter
 * a identidade pessoal da Karine Paulino. Histórico/testes/comentários
 * justificados (ex.: este próprio arquivo, o inventário em
 * docs/legispro/decoupling/) são exceção explícita — ver EXCLUDED abaixo.
 */

const ROOT = resolve(__dirname, "../../..");
const SCAN_DIRS = ["src/app", "src/components", "src/config", "src/lib"];

// Arquivos que citam a Karine de propósito (histórico/teste desta própria
// guarda) — nunca o runtime real.
const EXCLUDED_SUFFIXES = [".test.ts", ".test.tsx"];

const FORBIDDEN_PATTERNS: RegExp[] = [
  /karine/i,
  /paulino/i,
  /137\.760/, // OAB dela
  /99214-3922/, // telefone/WhatsApp dela
  /advkarinecorreia/i, // e-mail pessoal dela
  /karinepaulinoadvocacia/i, // domínio dela
];

/**
 * Remove comentários `//linha` e `/* bloco *\/` antes de checar padrões
 * proibidos — comentários explicando a HISTÓRIA da correção (ex.: "tinha o
 * e-mail pessoal real da Karine como fallback") são esperados e corretos
 * em todo este runtime (ver os commits desta fase); o que não pode existir
 * é a identidade dela em texto que roda/renderiza de verdade. Heurística
 * simples (não entende strings com "//" dentro, mas nenhum arquivo de
 * src/app/** hoje tem isso interagindo com os padrões proibidos abaixo).
 */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

function listFiles(dir: string): string[] {
  let out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      out = out.concat(listFiles(full));
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry)) {
      if (!EXCLUDED_SUFFIXES.some((suf) => entry.endsWith(suf))) {
        out.push(full);
      }
    }
  }
  return out;
}

describe("nenhuma identidade da Karine em src/app/** (runtime real)", () => {
  const files = SCAN_DIRS.flatMap((dir) => listFiles(join(ROOT, dir)));

  it("encontrou arquivos para varrer (a guarda não está rodando vazia)", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files)("%s não contém identidade da Karine", (file) => {
    const content = stripComments(readFileSync(file, "utf8"));
    for (const pattern of FORBIDDEN_PATTERNS) {
      expect(
        pattern.test(content),
        `${file} contém identidade pessoal (padrão ${pattern})`,
      ).toBe(false);
    }
  });
});

/**
 * Identidade visual: o vinho/bordô do site da Karine (primário #8B0000 e os
 * tons das "correções de contraste" que o acompanhavam) foi trocado pela
 * paleta do logo do LegisPro (src/config/brand.ts). Vale também para CSS,
 * Tailwind e manifest. Comentários contam a história; código não usa a cor.
 */
const WINE_COLOR_PATTERNS: RegExp[] = [
  /#(8b0000|6b0000|4a0000|2d0000|650000|690000|5e0000|590000|940202|941515|a33535|ab4646|8d0401|840507|820304|810203|790e11|74090c|710508|2b1208)\b/i,
  /rgba?\(\s*139\s*,\s*0\s*,\s*0\b/, // #8B0000 em rgb()
  /\b0 100% (27|21|15)%/, // #8B0000 e variações em HSL (CSS variables)
];

function listStyleFiles(dir: string): string[] {
  let out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out = out.concat(listStyleFiles(full));
    else if (/\.css$/.test(entry)) out.push(full);
  }
  return out;
}

describe("nenhuma cor vinho do site antigo (identidade visual do LegisPro)", () => {
  const files = [
    ...SCAN_DIRS.flatMap((dir) => listFiles(join(ROOT, dir))),
    ...listStyleFiles(join(ROOT, "src")),
    join(ROOT, "tailwind.config.js"),
    join(ROOT, "public/manifest.json"),
  ];

  it.each(files)("%s não usa tons vinho", (file) => {
    const content = stripComments(readFileSync(file, "utf8"));
    for (const pattern of WINE_COLOR_PATTERNS) {
      expect(
        pattern.test(content),
        `${file} usa cor vinho (padrão ${pattern})`,
      ).toBe(false);
    }
  });
});
