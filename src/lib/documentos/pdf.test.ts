/**
 * PDFs REAIS (jsPDF em Node) com dados sintéticos. Confere a estrutura do
 * arquivo: A4, número de páginas, imagens só quando há logotipo do
 * escritório, texto sem a troca de codificação que embaralha a linha.
 * A conferência visual (renderização em PNG) fica no roteiro de evidências
 * privadas — ver docs/legispro/DOCUMENTOS-GERADOR.md.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { makePng } from "@/lib/test-support/images";
import { DEFAULT_BRANDING, normalizeBranding } from "./branding";
import { DEFAULT_FORMAT } from "./format-options";
import { EMPTY_OFFICE_IDENTITY } from "./identidade";
import { buildDocumentPdf, pdfFilename, type DocumentPdfInput } from "./pdf";

function pngLogo(width: number, height: number) {
  const bytes = makePng(width, height);
  return {
    dataUrl: `data:image/png;base64,${bytes.toString("base64")}`,
    mime: "image/png" as const,
    width,
    height,
  };
}

const base: DocumentPdfInput = {
  title: "Contrato — Cliente Fictício",
  content:
    "CONTRATO DE HONORÁRIOS\n\nCLÁUSULA 1ª — DO OBJETO\nAção trabalhista, ônus da prova e órgão julgador: R$ 1.234,56 ≤ teto → ok ✓.",
  format: DEFAULT_FORMAT,
  branding: DEFAULT_BRANDING,
  identity: {
    ...EMPTY_OFFICE_IDENTITY,
    name: "Escritório Exemplo",
    city: "Campinas",
    state: "SP",
  },
  logo: null,
};

const raw = (input: DocumentPdfInput) => {
  const { doc, layout } = buildDocumentPdf(input, { compress: false });
  return { pdf: doc.output(), pages: layout.pages.length };
};

const count = (text: string, re: RegExp) => (text.match(re) ?? []).length;

describe("buildDocumentPdf — PDF real", () => {
  it("A4 (595,28 × 841,89 pt)", () => {
    const { pdf } = raw(base);
    // jsPDF grava com muitas casas: "595.2799999999999727 841.8899999999999864".
    const m = pdf.match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBeCloseTo(595.28, 2);
    expect(Number(m![2])).toBeCloseTo(841.89, 2);
  });

  it("sem logotipo: nenhuma imagem no arquivo (nunca o logo do LegisPro)", () => {
    const { pdf } = raw(base);
    expect(count(pdf, /\/Subtype \/Image/g)).toBe(0);
  });

  it("com logotipo: UMA imagem, reaproveitada em todas as páginas", () => {
    const long = {
      ...base,
      content: "Texto.\n".repeat(200),
      logo: pngLogo(600, 200),
    };
    const { pdf, pages } = raw(long);
    expect(pages).toBeGreaterThan(1);
    expect(count(pdf, /\/Subtype \/Image/g)).toBe(1);
  });

  it("marca-d'água usa transparência (ExtGState com opacidade)", () => {
    const { pdf } = raw({
      ...base,
      logo: pngLogo(400, 400),
      branding: normalizeBranding({
        watermark: { enabled: true, opacity: 0.06 },
      }),
    });
    expect(pdf).toMatch(/\/ca 0\.06/);
  });

  it("texto em WinAnsi: nada de linha recodificada em UTF-16 (texto embaralhado)", () => {
    const { pdf } = raw(base);
    // jsPDF recodifica a linha inteira em hex UTF-16 (<FEFF…>) quando há
    // caractere fora da fonte; o saneamento impede isso.
    expect(pdf).not.toMatch(/<FEFF/i);
    expect(pdf).toContain("<=");
    expect(pdf).toContain("->");
  });

  it("modelos padrão com dados sintéticos geram PDF válido", () => {
    const seed = JSON.parse(
      readFileSync(
        join(process.cwd(), "prisma/seed-document-templates.json"),
        "utf8",
      ),
    ) as { name: string; content: string }[];
    for (const t of seed) {
      const { pdf, pages } = raw({
        ...base,
        title: t.name,
        content: t.content,
      });
      expect(pdf.startsWith("%PDF-")).toBe(true);
      expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
      expect(pages).toBeGreaterThanOrEqual(1);
    }
  });

  it("logo corrompido não derruba o documento (sai sem a imagem)", () => {
    const broken = {
      ...pngLogo(100, 100),
      dataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGQ=",
    };
    expect(() => buildDocumentPdf({ ...base, logo: broken })).not.toThrow();
  });
});

describe("pdfFilename", () => {
  it("sem acento nem caractere especial", () => {
    expect(pdfFilename("Procuração — João / Ação")).toBe(
      "procuracao-joao-acao.pdf",
    );
    expect(pdfFilename("!!!")).toBe("documento.pdf");
  });
});
