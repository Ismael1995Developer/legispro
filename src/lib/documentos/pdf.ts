/**
 * Geração de PDF no navegador (jsPDF) a partir do conteúdo de texto já
 * resolvido. Usa o papel timbrado oficial (logo no topo + rodapé com contato)
 * como fundo de página A4; o texto é renderizado na área central, paginando.
 * Se o timbrado não carregar, cai num cabeçalho de texto simples (fallback).
 *
 * Aceita `DocumentFormatOptions` para personalizar fonte, tamanho, espaçamento
 * e alinhamento — controlados pelo bloco DocumentFormatControls.
 */

import { jsPDF } from "jspdf";
import { OFFICE } from "./office";
import { DEFAULT_FORMAT, type DocumentFormatOptions } from "./format-options";

/** Papel timbrado A4 (cabeçalho + rodapé da marca) em public/. */
const LETTERHEAD_URL = "/images/logo-documento.png";

let cachedLetterhead: string | null = null;

/** Carrega o timbrado como dataURL (cacheado). Null se falhar. */
async function loadLetterhead(): Promise<string | null> {
  if (cachedLetterhead) return cachedLetterhead;
  if (typeof window === "undefined") return null;
  try {
    const res = await fetch(LETTERHEAD_URL);
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    cachedLetterhead = dataUrl;
    return dataUrl;
  } catch {
    return null;
  }
}

function sanitize(text: string): string {
  return text.replace(/\r\n/g, "\n").replace(/\t/g, "    ");
}

/** Gera o PDF e dispara o download. Retorna o nome do arquivo. */
export async function downloadDocumentPdf(
  title: string,
  content: string,
  format: DocumentFormatOptions = DEFAULT_FORMAT,
): Promise<string> {
  const doc = new jsPDF({ unit: "pt", format: "a4" });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const letterhead = await loadLetterhead();

  const margin = format.sideMargin;
  const topMargin = letterhead ? 130 : 56;
  const bottomMargin = letterhead ? 90 : 56;
  const maxWidth = pageWidth - margin * 2;
  const bodyLineHeight = format.bodyFontSize * format.lineHeight;
  const titleLineHeight = format.titleFontSize * 1.4;
  const paragraphGap = bodyLineHeight * (1 + format.paragraphSpacing);

  const paintBackground = () => {
    if (letterhead) {
      doc.addImage(
        letterhead,
        "PNG",
        0,
        0,
        pageWidth,
        pageHeight,
        "letterhead",
        "FAST",
      );
    }
  };

  paintBackground();
  let y = topMargin;

  // Cabeçalho de texto apenas quando NÃO há timbrado (fallback).
  if (!letterhead) {
    doc.setFont(format.fontFamily, "bold");
    doc.setFontSize(12);
    doc.text(OFFICE.name, pageWidth / 2, y, { align: "center" });
    y += 14;
    doc.setFont(format.fontFamily, "normal");
    doc.setFontSize(9);
    doc.setTextColor(110);
    doc.text(`${OFFICE.oab}  •  ${OFFICE.cityState}`, pageWidth / 2, y, {
      align: "center",
    });
    y += 8;
    doc.setDrawColor(210);
    doc.line(margin, y, pageWidth - margin, y);
    y += 28;
  }

  // Título do documento
  doc.setTextColor(20);
  doc.setFont(format.fontFamily, format.boldTitle ? "bold" : "normal");
  doc.setFontSize(format.titleFontSize);
  for (const line of doc.splitTextToSize(title, maxWidth) as string[]) {
    doc.text(line, pageWidth / 2, y, { align: "center" });
    y += titleLineHeight;
  }
  y += bodyLineHeight * 0.75;

  // Corpo — preserva parágrafos (linhas em branco) e quebra por largura
  doc.setFont(format.fontFamily, "normal");
  doc.setFontSize(format.bodyFontSize);
  doc.setTextColor(20);

  const drawLine = (line: string, isFirstOfPara: boolean) => {
    if (y > pageHeight - bottomMargin) {
      doc.addPage();
      paintBackground();
      y = topMargin;
    }

    if (format.textAlign === "center") {
      doc.text(line, pageWidth / 2, y, { align: "center" });
    } else if (format.textAlign === "justify") {
      // Última linha do parágrafo não é justificada (regra tipográfica).
      doc.text(line, margin, y);
    } else {
      const x = margin + (isFirstOfPara ? format.firstLineIndent : 0);
      doc.text(line, x, y);
    }
    y += bodyLineHeight;
  };

  const drawJustifiedLine = (line: string, isLast: boolean, indent: number) => {
    if (y > pageHeight - bottomMargin) {
      doc.addPage();
      paintBackground();
      y = topMargin;
    }
    if (isLast || !line.includes(" ")) {
      doc.text(line, margin + indent, y);
    } else {
      // Justificação manual: distribui o espaço restante entre as palavras.
      const words = line.split(/\s+/).filter(Boolean);
      if (words.length < 2) {
        doc.text(line, margin + indent, y);
      } else {
        const usable = maxWidth - indent;
        const textW = doc.getTextWidth(words.join(" "));
        const extra = usable - textW;
        const gap = extra / (words.length - 1);
        let x = margin + indent;
        for (let i = 0; i < words.length; i++) {
          doc.text(words[i], x, y);
          x += doc.getTextWidth(words[i]) + doc.getTextWidth(" ") + gap;
        }
      }
    }
    y += bodyLineHeight;
  };

  const paragraphs = sanitize(content).split("\n");
  for (const para of paragraphs) {
    if (para.trim() === "") {
      y += paragraphGap - bodyLineHeight;
      continue;
    }
    // Primeira linha pode ter recuo; calcula largura útil reduzida.
    const indent = format.firstLineIndent;
    const firstWidth = maxWidth - indent;

    if (format.textAlign === "justify") {
      // Quebra a primeira linha com largura reduzida e o resto cheio.
      const firstLines = doc.splitTextToSize(para, firstWidth) as string[];
      if (firstLines.length === 1) {
        drawJustifiedLine(firstLines[0], true, indent);
      } else {
        drawJustifiedLine(firstLines[0], false, indent);
        const rest = para.slice(firstLines[0].length).trimStart();
        const restLines = doc.splitTextToSize(rest, maxWidth) as string[];
        for (let i = 0; i < restLines.length; i++) {
          drawJustifiedLine(restLines[i], i === restLines.length - 1, 0);
        }
      }
    } else {
      const lines = doc.splitTextToSize(para, maxWidth) as string[];
      for (let i = 0; i < lines.length; i++) {
        drawLine(lines[i], i === 0);
      }
    }
    y += paragraphGap - bodyLineHeight;
  }

  const filename = `${slugify(title)}.pdf`;
  doc.save(filename);
  return filename;
}

function slugify(text: string): string {
  return (
    text
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase()
      .slice(0, 60) || "documento"
  );
}
