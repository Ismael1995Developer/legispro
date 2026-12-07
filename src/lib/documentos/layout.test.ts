import { describe, expect, it } from "vitest";
import seed from "../../../prisma/seed-document-templates.json";
import { DEFAULT_BRANDING, MM_TO_PT, normalizeBranding } from "./branding";
import { DEFAULT_FORMAT } from "./format-options";
import { EMPTY_OFFICE_IDENTITY, type OfficeIdentity } from "./identidade";
import {
  A4_HEIGHT_PT,
  A4_WIDTH_PT,
  isHeadingLine,
  layoutDocument,
  pageElements,
  splitBlocks,
  wrapText,
  type DocumentLayout,
  type LayoutInput,
  type TextElement,
} from "./layout";
import { createPdfMeasurer } from "./pdf";

const measurer = createPdfMeasurer();

const office: OfficeIdentity = {
  name: "Escritório Exemplo Advocacia",
  lawyerName: "Dra. Exemplo",
  oab: "OAB/SP 111.111",
  cnpj: "11.222.333/0001-81",
  address: "Rua Fictícia, 100",
  city: "Campinas",
  state: "SP",
  phone: "(19) 3000-0000",
  email: "contato@exemplo.invalid",
};

const contrato = (seed as { type: string; content: string }[]).find(
  (t) => t.type === "contrato",
)!.content;

function layout(overrides: Partial<LayoutInput> = {}): DocumentLayout {
  return layoutDocument(
    {
      content: contrato,
      format: DEFAULT_FORMAT,
      branding: DEFAULT_BRANDING,
      identity: office,
      logo: { width: 900, height: 300 },
      ...overrides,
    },
    measurer,
  );
}

const texts = (els: { kind: string }[]) =>
  els.filter((e): e is TextElement => e.kind === "text");

describe("splitBlocks / isHeadingLine", () => {
  it("título, cláusulas e blocos de assinatura", () => {
    const blocks = splitBlocks(contrato);
    expect(blocks[0].kind).toBe("title");
    expect(blocks.filter((b) => b.kind === "heading").length).toBe(7);
    const sigs = blocks.filter((b) => b.kind === "signature");
    expect(sigs).toHaveLength(2);
    expect(sigs[0].lines).toEqual([
      "_____________________________________",
      "{{nome_cliente}}",
      "CONTRATANTE",
    ]);
  });

  it("linha com variável ou terminada em ponto não é título", () => {
    expect(isHeadingLine("CLÁUSULA 1ª — DO OBJETO")).toBe(true);
    expect(isHeadingLine("CONTRATANTE: {{nome_cliente}}")).toBe(false);
    expect(isHeadingLine("FICA ELEITO O FORO.")).toBe(false);
  });
});

describe("wrapText", () => {
  it("nenhuma linha passa da largura; palavra enorme é partida", () => {
    const m = (s: string) => measurer.width(s, "helvetica", "normal", 11);
    const lines = wrapText(`texto ${"x".repeat(300)} fim`, m, 200, 200);
    for (const l of lines) expect(m(l)).toBeLessThanOrEqual(200 + 0.01);
    expect(lines.join("")).toContain("fim");
  });
});

describe("layoutDocument — página A4, margens e paginação", () => {
  it("A4 em pontos", () => {
    const l = layout();
    expect(l.width).toBeCloseTo(A4_WIDTH_PT);
    expect(l.height).toBeCloseTo(A4_HEIGHT_PT);
  });

  it("conteúdo nunca sai da área do corpo nem invade margens", () => {
    for (const margins of [
      { top: 10, bottom: 10, left: 10, right: 10 },
      { top: 45, bottom: 45, left: 45, right: 45 },
    ]) {
      const l = layout({ branding: normalizeBranding({ margins }) });
      for (const p of l.pages) {
        for (const el of texts(p.content)) {
          expect(el.x).toBeGreaterThanOrEqual(margins.left * MM_TO_PT - 0.01);
          expect(el.x + el.width).toBeLessThanOrEqual(
            A4_WIDTH_PT - margins.right * MM_TO_PT + 0.5,
          );
          expect(el.y).toBeGreaterThan(p.body.top);
          expect(el.y).toBeLessThanOrEqual(p.body.bottom + 0.01);
        }
        for (const el of pageElements(p)) {
          if (el.kind === "text") {
            expect(el.y).toBeLessThanOrEqual(
              A4_HEIGHT_PT - margins.bottom * MM_TO_PT + 0.01,
            );
          }
        }
      }
    }
  });

  it("texto extenso pagina e numera 'Página n de N'", () => {
    const long = Array.from(
      { length: 60 },
      (_, i) =>
        `${i + 1}. Parágrafo longo de teste com acentuação — ação, ônus, órgão, cláusula — repetido para forçar várias páginas no documento.`,
    ).join("\n");
    const l = layout({ content: long });
    expect(l.pages.length).toBeGreaterThan(2);
    l.pages.forEach((p) => {
      const labels = texts(p.footer).map((t) => t.text);
      expect(labels).toContain(`Página ${p.number} de ${l.pages.length}`);
    });
  });

  it("uma página só: sem numeração", () => {
    const l = layout({ content: "DECLARAÇÃO\n\nTexto curto." });
    expect(l.pages).toHaveLength(1);
    expect(
      texts(l.pages[0].footer).some((t) => t.text.startsWith("Página")),
    ).toBe(false);
  });
});

describe("layoutDocument — assinaturas e títulos", () => {
  it("bloco de assinatura nunca é dividido entre páginas", () => {
    // Enche o começo para a assinatura cair em vários pontos da página.
    for (let extra = 0; extra < 40; extra++) {
      const content = `${"Linha de enchimento.\n".repeat(extra)}${contrato}`;
      const l = layout({ content });
      let signatures = 0;
      for (const p of l.pages) {
        const items = texts(p.content);
        items.forEach((t, i) => {
          if (!/^_{8,}$/.test(t.text)) return;
          signatures++;
          // Nome e papel logo abaixo, na MESMA página.
          expect(items[i + 1]?.y, `extra=${extra}`).toBeGreaterThan(t.y);
          expect(items[i + 2]?.y, `extra=${extra}`).toBeGreaterThan(t.y);
        });
      }
      expect(signatures).toBe(2);
    }
  });

  it("nenhuma página só com assinatura: o fecho (local/data) vai junto", () => {
    for (let extra = 0; extra < 40; extra++) {
      const l = layout({
        content: `${"Linha de enchimento.\n".repeat(extra)}${contrato}`,
      });
      for (const p of l.pages) {
        const items = texts(p.content).map((t) => t.text);
        if (!items.some((t) => /^_{8,}$/.test(t))) continue;
        expect(items, `extra=${extra} p${p.number}`).toContain(
          "{{local_data}}",
        );
      }
    }
  });

  it("assinatura não sobrepõe o rodapé", () => {
    const l = layout();
    for (const p of l.pages) {
      const footerTop = Math.min(
        ...pageElements({ ...p, header: [], content: [], watermark: [] }).map(
          (e) =>
            e.kind === "text"
              ? e.y - e.size
              : e.kind === "rule"
                ? e.y1
                : Infinity,
        ),
      );
      for (const t of texts(p.content)) expect(t.y).toBeLessThan(footerTop);
    }
  });

  it("título de cláusula não fica sozinho no pé da página", () => {
    // No corpo, negrito = título do documento ou de cláusula (o rótulo
    // "CONTRATANTE" da assinatura também é maiúsculo, mas não é negrito).
    const isClauseHeading = (t: TextElement) => t.style === "bold";
    for (let extra = 0; extra < 40; extra++) {
      const l = layout({
        content: `${"Enchimento.\n".repeat(extra)}${contrato}`,
      });
      for (const p of l.pages) {
        const last = texts(p.content).at(-1)!;
        expect(isClauseHeading(last), `extra=${extra} p${p.number}`).toBe(
          false,
        );
      }
    }
  });
});

describe("layoutDocument — logotipo, cabeçalho e marca-d'água", () => {
  const logos = {
    horizontal: { width: 1200, height: 300 },
    quadrado: { width: 500, height: 500 },
    vertical: { width: 300, height: 900 },
  };

  for (const [name, logo] of Object.entries(logos)) {
    it(`logotipo ${name}: proporcional, no cabeçalho, sem cobrir o texto`, () => {
      for (const logoAlign of ["left", "center", "right"] as const) {
        const l = layout({
          logo,
          branding: normalizeBranding({ logoAlign }),
        });
        for (const p of l.pages) {
          const img = p.header.find((e) => e.kind === "image");
          expect(img, `${name}/${logoAlign}`).toBeDefined();
          if (img?.kind !== "image") continue;
          expect(img.width / img.height).toBeCloseTo(
            logo.width / logo.height,
            5,
          );
          // Nunca a página inteira (o defeito original).
          expect(img.width).toBeLessThan(A4_WIDTH_PT / 2);
          expect(img.height).toBeLessThanOrEqual(64);
          expect(img.y + img.height).toBeLessThan(p.body.top);
          expect(img.opacity).toBe(1);
        }
      }
    });
  }

  it("sem logotipo e sem dados do escritório: documento limpo, sem imagem", () => {
    const l = layout({ logo: null, identity: EMPTY_OFFICE_IDENTITY });
    for (const p of l.pages) {
      expect(pageElements(p).some((e) => e.kind === "image")).toBe(false);
      expect(p.header).toHaveLength(0);
    }
  });

  it("logotipo desligado no documento: sem imagem, mesmo havendo logo", () => {
    const l = layout({ branding: normalizeBranding({ showLogo: false }) });
    expect(
      l.pages.every((p) => p.header.every((e) => e.kind !== "image")),
    ).toBe(true);
  });

  it("marca-d'água só quando ligada E com logotipo; clara e dentro do corpo", () => {
    expect(layout().pages.every((p) => p.watermark.length === 0)).toBe(true);
    const on = normalizeBranding({
      watermark: { enabled: true, opacity: 0.05 },
    });
    expect(
      layout({ logo: null, branding: on }).pages.every(
        (p) => p.watermark.length === 0,
      ),
    ).toBe(true);
    const l = layout({ branding: on });
    for (const p of l.pages) {
      const [wm] = p.watermark;
      expect(wm.opacity).toBe(0.05);
      expect(wm.y).toBeGreaterThanOrEqual(p.body.top);
      expect(wm.y + wm.height).toBeLessThanOrEqual(p.body.bottom);
      // Desenhada antes (por baixo) do texto.
      expect(pageElements(p)[0]).toBe(wm);
    }
  });

  it("cabeçalho só na primeira página quando configurado", () => {
    const l = layout({
      branding: normalizeBranding({ header: { allPages: false } }),
    });
    expect(l.pages.length).toBeGreaterThan(1);
    expect(l.pages[0].header.length).toBeGreaterThan(0);
    expect(l.pages.slice(1).every((p) => p.header.length === 0)).toBe(true);
    // Sem cabeçalho, o corpo começa na margem superior.
    expect(l.pages[1].body.top).toBeLessThan(l.pages[0].body.top);
  });

  it("minuta marca toda página", () => {
    const l = layout({ draft: true });
    for (const p of l.pages) {
      expect(
        texts(p.header).some((t) => t.warning && t.text.startsWith("MINUTA")),
      ).toBe(true);
    }
  });

  it("campos pendentes ficam marcados para a prévia", () => {
    const l = layout();
    const pending = texts(l.pages[0].content).filter((t) => t.pending);
    expect(pending.some((t) => t.text.includes("{{nome_cliente}}"))).toBe(true);
  });
});
