import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  GUIDES,
  GUIDE_AREAS,
  currentGuides,
  findGuide,
  guideId,
  isValidGuideKey,
} from "./guides";

const ROOT = path.resolve(__dirname, "../../..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)
      ? [full]
      : [];
  });
}

describe("catálogo de orientações", () => {
  it("chave e versão únicas; chave no formato area.assunto; versão inteira ≥ 1", () => {
    const ids = GUIDES.map((g) => guideId(g.key, g.version));
    expect(new Set(ids).size).toBe(ids.length);
    for (const g of GUIDES) {
      expect(isValidGuideKey(g.key)).toBe(true);
      expect(Number.isInteger(g.version) && g.version >= 1).toBe(true);
      expect(g.key.startsWith(`${g.area}.`)).toBe(true);
    }
  });

  it("toda orientação tem área conhecida, título e texto", () => {
    for (const g of GUIDES) {
      expect(Object.keys(GUIDE_AREAS)).toContain(g.area);
      expect(g.title.trim().length).toBeGreaterThan(3);
      expect(g.body.length).toBeGreaterThan(0);
      for (const p of g.body) expect(p.trim().length).toBeGreaterThan(10);
    }
  });

  it("cobre as áreas da integração inicial e a do plano", () => {
    expect(new Set(GUIDES.map((g) => g.area))).toEqual(
      new Set([
        "permissoes",
        "departamentos",
        "responsabilidade",
        "oab",
        "monitoramento",
        "acoes",
        "plano",
      ]),
    );
  });

  it("textos das telas sem os nomes internos de fonte (regra de nomenclatura)", () => {
    for (const g of GUIDES) {
      const text = [g.title, ...g.body].join(" ");
      expect(text).not.toMatch(/\bDJEN\b|\bSIJ\b/);
    }
  });

  it("aprendizado é separado de termos e consentimentos legais", () => {
    for (const g of GUIDES) {
      const all = [g.key, g.title, ...g.body].join(" ").toLowerCase();
      expect(all).not.toMatch(/consentimento|lgpd|termos? de uso|aceite/);
    }
    // O código do guia nunca toca nos registros de consentimento/termos.
    const files = [
      ...sourceFiles(path.join(ROOT, "src/lib/aprendizado")),
      ...sourceFiles(path.join(ROOT, "src/components/guia")),
    ];
    for (const file of files) {
      const code = readFileSync(file, "utf8");
      expect(code, file).not.toMatch(
        /lgpdConsent|marketingConsent|privacyTimestamps|adultDeclar|AnnouncementReceipt/,
      );
    }
  });

  it("findGuide/currentGuides: a versão mais recente de cada chave", () => {
    for (const g of currentGuides()) {
      expect(findGuide(g.key, g.version)).toBe(g);
    }
    expect(findGuide("nao.existe", 1)).toBeUndefined();
    expect(findGuide("acoes.quadro", 999)).toBeUndefined();
  });

  it("toda <HelpHint guide=…> usada nas telas existe no catálogo, e vice-versa", () => {
    const known = new Set(GUIDES.map((g) => g.key));
    const used = new Set<string>();
    for (const file of sourceFiles(path.join(ROOT, "src"))) {
      const code = readFileSync(file, "utf8");
      for (const m of code.matchAll(/<HelpHint[^>]*\bguide="([^"]+)"/g)) {
        used.add(m[1]);
      }
    }
    expect(used.size).toBeGreaterThanOrEqual(9);
    for (const key of used) expect(known, key).toContain(key);
    // E cada orientação do catálogo está em alguma tela (sem texto órfão).
    for (const key of known) expect(used, key).toContain(key);
  });
});
