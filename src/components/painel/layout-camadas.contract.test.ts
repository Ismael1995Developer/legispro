import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Hotfix de layout — escala de camadas (z-index) do painel. Documentada em
 * docs/legispro/LAYOUT-UX-PLANO.md. Impede que conteúdo de página volte a
 * pintar por cima do cabeçalho fixo ou que um modal fique abaixo dele.
 */

const ROOT = process.cwd();
const SCANNED = [
  "src/components/painel",
  "src/components/plano",
  "src/components/guia",
  "src/components/ui",
  "src/app/painel",
];
/** Vivem DENTRO do cabeçalho: o z-index deles é relativo ao cabeçalho. */
const INSIDE_HEADER = new Set([
  "src/components/painel/PanelShell.tsx",
  "src/components/painel/UserMenu.tsx",
  "src/components/painel/comunicacao/NovidadesBell.tsx",
  "src/components/painel/notificacoes/NotificacoesBell.tsx",
  "src/components/painel/reminders/ReminderBell.tsx",
]);
const HEADER_Z = 30;

function files(dir: string): string[] {
  const abs = join(ROOT, dir);
  return readdirSync(abs).flatMap((name) => {
    const full = join(abs, name);
    if (statSync(full).isDirectory()) return files(relative(ROOT, full));
    return /\.tsx$/.test(name)
      ? [relative(ROOT, full).replace(/\\/g, "/")]
      : [];
  });
}

/**
 * Trechos de classe com `z-`, linha a linha: string entre aspas, ou trecho de
 * template literal até a crase (ou o fim da linha, se ela continuar abaixo).
 */
function classStrings(source: string): string[] {
  return source
    .split(/\r?\n/)
    .flatMap((line) => line.match(/"[^"]*"|`[^`]*`?/g) ?? [])
    .filter((segment) => /\bz-(?:\d+|\[\d+\])/.test(segment));
}

function zValue(cls: string): number | null {
  const m = cls.match(/(?:^|[\s"'`])z-(\d+|\[(\d+)\])(?=[\s"'`]|$)/);
  if (!m) return null;
  return Number(m[2] ?? m[1]);
}

const shell = readFileSync(
  join(ROOT, "src/components/painel/PanelShell.tsx"),
  "utf8",
);

describe("camadas do painel (hotfix de layout)", () => {
  it("cabeçalho z-30 < fundo do menu móvel z-40 < menu lateral z-50", () => {
    expect(shell).toMatch(/data-panel-header[\s\S]*?"sticky top-0 z-30 /);
    expect(shell).toMatch(/"fixed inset-0 z-40 bg-black\/45 lg:hidden"/);
    expect(shell).toMatch(/fixed inset-y-0 left-0 z-50 /);
  });

  it("conteúdo de página (absolute/sticky) fica abaixo do cabeçalho", () => {
    const offenders: string[] = [];
    for (const file of SCANNED.flatMap(files)) {
      if (INSIDE_HEADER.has(file) || /\.test\.tsx$/.test(file)) continue;
      const source = readFileSync(join(ROOT, file), "utf8");
      for (const cls of classStrings(source)) {
        if (!/\b(absolute|sticky)\b/.test(cls) || /\bfixed\b/.test(cls)) {
          continue;
        }
        const z = zValue(cls);
        if (z !== null && z >= HEADER_Z) {
          offenders.push(`${file}: z-${z}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("sobreposição de tela inteira com z próprio cobre o cabeçalho", () => {
    const offenders: string[] = [];
    for (const file of SCANNED.flatMap(files)) {
      if (/\.test\.tsx$/.test(file)) continue;
      const source = readFileSync(join(ROOT, file), "utf8");
      for (const cls of classStrings(source)) {
        if (!/\bfixed\b/.test(cls) || !/\binset-0\b/.test(cls)) continue;
        const z = zValue(cls);
        if (z !== null && z <= HEADER_Z) offenders.push(`${file}: z-${z}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
