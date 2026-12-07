/**
 * PDF do documento (jsPDF). Desenha a diagramação de `layout.ts` — a mesma
 * que a prévia mostra — em A4, com texto real (pesquisável e copiável).
 *
 * Roda no navegador (download) e no Node (testes que geram PDFs reais).
 * Não usa nenhuma imagem do LegisPro: só o logotipo do escritório, quando
 * houver e estiver ligado; sem ele, o documento sai limpo.
 */
import { GState, jsPDF } from "jspdf";
import {
  layoutDocument,
  pageElements,
  type DocumentLayout,
  type LayoutInput,
  type TextMeasurer,
} from "./layout";
import type { LogoAsset } from "./logo-image";

/** `getStringUnitWidth` aceita `kerning`, que a tipagem do jsPDF omite. */
type UnitWidth = (text: string, options: { kerning: object }) => number;

/**
 * Medidor de texto com a métrica das fontes padrão do PDF.
 *
 * SEM kerning de propósito: `getTextWidth` desconta o kerning ("AT", "TA"),
 * mas `doc.text` desenha sem ele. Medindo com kerning, "CONTRATANTE:" saía
 * ~3 pt mais estreito que o desenhado e colava na palavra seguinte.
 */
export function createPdfMeasurer(doc: jsPDF = newPdf()): TextMeasurer {
  const cache = new Map<string, number>();
  const unitWidth = (doc.getStringUnitWidth as unknown as UnitWidth).bind(doc);
  return {
    width(text, font, style, size) {
      const key = `${font}|${style}|${size}|${text}`;
      const hit = cache.get(key);
      if (hit !== undefined) return hit;
      doc.setFont(font, style);
      doc.setFontSize(size);
      const w = unitWidth(text, { kerning: {} }) * size;
      cache.set(key, w);
      return w;
    },
  };
}

function newPdf(compress = true): jsPDF {
  return new jsPDF({ unit: "pt", format: "a4", compress });
}

export interface DocumentPdfInput extends Omit<LayoutInput, "logo"> {
  /** Título do arquivo/metadado (não é impresso: o modelo traz o seu). */
  title: string;
  logo: LogoAsset | null;
}

export function layoutForPdf(
  input: DocumentPdfInput,
  measurer: TextMeasurer = createPdfMeasurer(),
): DocumentLayout {
  return layoutDocument(
    {
      ...input,
      logo: input.logo
        ? { width: input.logo.width, height: input.logo.height }
        : null,
    },
    measurer,
  );
}

/**
 * Monta o PDF inteiro. Não salva nem baixa. `compress: false` só para teste
 * (deixa o texto legível no arquivo).
 */
export function buildDocumentPdf(
  input: DocumentPdfInput,
  options: { compress?: boolean } = {},
): {
  doc: jsPDF;
  layout: DocumentLayout;
} {
  const doc = newPdf(options.compress ?? true);
  const layout = layoutForPdf(input, createPdfMeasurer(doc));
  renderLayout(doc, layout, input.logo);
  doc.setProperties({ title: input.title, creator: "LegisPro" });
  doc.setLanguage("pt-BR");
  return { doc, layout };
}

function renderLayout(
  doc: jsPDF,
  layout: DocumentLayout,
  logo: LogoAsset | null,
) {
  const imageFormat = logo?.mime === "image/jpeg" ? "JPEG" : "PNG";
  layout.pages.forEach((page, index) => {
    if (index > 0) doc.addPage("a4", "portrait");
    for (const el of pageElements(page)) {
      if (el.kind === "image") {
        if (!logo) continue;
        if (el.opacity < 1) {
          doc.saveGraphicsState();
          doc.setGState(new GState({ opacity: el.opacity }));
        }
        try {
          doc.addImage(
            logo.dataUrl,
            imageFormat,
            el.x,
            el.y,
            el.width,
            el.height,
            "office-logo",
            "MEDIUM",
          );
        } catch {
          // Imagem gravada que não decodifica (o envio já confere isso):
          // o documento sai sem ela em vez de não sair.
        }
        if (el.opacity < 1) doc.restoreGraphicsState();
      } else if (el.kind === "rule") {
        doc.setDrawColor(el.gray);
        doc.setLineWidth(el.thickness);
        doc.line(el.x1, el.y1, el.x2, el.y2);
      } else {
        doc.setFont(el.font, el.style);
        doc.setFontSize(el.size);
        if (el.warning) doc.setTextColor(185, 28, 28);
        else doc.setTextColor(el.gray);
        doc.text(el.text, el.x, el.y);
      }
    }
  });
}

/** Nome de arquivo seguro a partir do título. */
export function pdfFilename(title: string): string {
  const slug =
    title
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase()
      .slice(0, 60) || "documento";
  return `${slug}.pdf`;
}

/** Gera o PDF e dispara o download (navegador). Devolve o nome do arquivo. */
export function downloadDocumentPdf(input: DocumentPdfInput): string {
  const { doc } = buildDocumentPdf(input);
  const filename = pdfFilename(input.title);
  doc.save(filename);
  return filename;
}
