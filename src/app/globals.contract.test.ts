import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

/** Remove comentários para olhar só as regras. */
const rules = css.replace(/\/\*[\s\S]*?\*\//g, "");

/** Pares `seletor { corpo }` (também os de dentro de @media/@layer). */
function blocks(source: string): { selector: string; body: string }[] {
  const out: { selector: string; body: string }[] = [];
  for (const m of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    out.push({ selector: m[1].trim(), body: m[2] });
  }
  return out;
}

describe("globals.css — sem regra global em tag semântica (A5.7 + hotfix)", () => {
  it.each(["header", "footer", "nav"])(
    "nenhum seletor estiliza <%s> solto",
    (tag) => {
      // `header {`, `footer,`, `nav *`, `footer .x` — só vale atributo ou
      // classe (`[data-panel-header]`). O `(?!\])` ignora o nome em atributo.
      const bare =
        rules.match(
          new RegExp(`(^|[\\s,{}>+~(])${tag}(?![\\w-])(?!\\])`, "gm"),
        ) ?? [];
      expect(bare).toEqual([]);
    },
  );

  it("o cabeçalho do painel continua marcado para o design system", () => {
    expect(rules).toContain("[data-panel-header]");
  });
});

describe("globals.css — alturas e pesos ficam com os utilitários (hotfix)", () => {
  const all = blocks(rules);

  it("nenhuma regra global anula altura de coluna flex", () => {
    // A regra legada `.flex.flex-col { height:auto !important }` quebrava
    // h-full/min-h-* em todo o painel. Só o quadro de Ações (`:has`) pode
    // prender o shell à janela.
    const bad = all.filter(
      (b) =>
        /\.flex\.flex-col/.test(b.selector) &&
        !/:has\(/.test(b.selector) &&
        /(^|;)\s*(min-)?height\s*:/.test(b.body),
    );
    expect(bad.map((b) => b.selector)).toEqual([]);
  });

  it("utilitários de altura do Tailwind não são sobrescritos", () => {
    const bad = all.filter((b) =>
      b.selector
        .split(",")
        .some((s) =>
          /^\.(min-h-screen|h-screen|h-full|min-h-full)$/.test(s.trim()),
        ),
    );
    expect(bad.map((b) => b.selector)).toEqual([]);
  });

  it("nenhum font-weight !important em tag ou utilitário de peso", () => {
    // Lato só tem 100/300/400/700/900: o `.font-semibold { 500 !important }`
    // legado virava Regular, e `p, span, div { 400 !important }` apagava o
    // peso pedido pela classe.
    const offenders = all
      .filter((b) => /font-weight\s*:[^;]*!important/.test(b.body))
      .map((b) => b.selector)
      .filter(
        (s) =>
          /(^|[\s,])(p|span|div|a|button|label|input|textarea|h[1-6])(?![\w-])/.test(
            s,
          ) ||
          /\.font-(thin|light|normal|medium|semibold|bold|extrabold|black)\b/.test(
            s,
          ),
      )
      // Botão de cookies legado: seletor de atributo, não atinge o painel.
      .filter((s) => !/aria-label\*=/.test(s));
    expect(offenders).toEqual([]);
  });
});

describe("globals.css — cor fica com o componente (hotfix)", () => {
  const all = blocks(rules);

  it("nenhuma cor forçada em tudo que está dentro de modal ou cartão", () => {
    // `.fixed.inset-0 .bg-white *` e `.bg-white.rounded-2xl *` com cor
    // `!important` apagavam o asterisco de obrigatório, selos e avisos.
    const bad = all.filter(
      (b) =>
        /\.fixed\.inset-0|\.bg-white\.rounded-2xl/.test(b.selector) &&
        /(^|;)\s*color\s*:[^;]*!important/.test(b.body),
    );
    expect(bad.map((b) => b.selector.slice(0, 60))).toEqual([]);
  });

  it("combinação de tamanho/peso não força cor (sem olhar o fundo)", () => {
    // `.font-medium.text-xs` e `.text-xs.font-semibold` com cor
    // `!important` venciam `.text-white`: texto escuro sobre azul-marinho.
    const bad = all.filter(
      (b) =>
        b.selector
          .split(",")
          .some((s) =>
            /^(\.(text-(xs|sm|base)|font-[a-z]+)){2,}$/.test(s.trim()),
          ) && /(^|;)\s*color\s*:[^;]*!important/.test(b.body),
    );
    expect(bad.map((b) => b.selector)).toEqual([]);
  });
});
