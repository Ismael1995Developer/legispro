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
