/**
 * Geração de PDF no navegador (jsPDF) a partir do conteúdo de texto já
 * resolvido. Usa o papel timbrado oficial (logo no topo + rodapé com contato)
 * como fundo de página A4; o texto é renderizado na área central, paginando.
 * Se o timbrado não carregar, cai num cabeçalho de texto simples (fallback).
 */

import { jsPDF } from "jspdf";
import { OFFICE } from "./office";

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
): Promise<string> {
  const doc = new jsPDF({ unit: "pt", format: "a4" });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const letterhead = await loadLetterhead();

  // Margens: com timbrado, o texto começa abaixo do cabeçalho e termina acima
  // do rodapé da arte; sem timbrado, margem uniforme.
  const margin = 64;
  const topMargin = letterhead ? 130 : 56;
  const bottomMargin = letterhead ? 90 : 56;
  const maxWidth = pageWidth - margin * 2;
  const lineHeight = 16;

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
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(OFFICE.name, pageWidth / 2, y, { align: "center" });
    y += 14;
    doc.setFont("helvetica", "normal");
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
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  for (const line of doc.splitTextToSize(title, maxWidth) as string[]) {
    doc.text(line, pageWidth / 2, y, { align: "center" });
    y += 18;
  }
  y += 12;

  // Corpo — preserva parágrafos (linhas em branco) e quebra por largura
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(20);

  const paragraphs = sanitize(content).split("\n");
  for (const para of paragraphs) {
    if (para.trim() === "") {
      y += lineHeight; // espaço entre parágrafos
      continue;
    }
    const lines = doc.splitTextToSize(para, maxWidth) as string[];
    for (const line of lines) {
      if (y > pageHeight - bottomMargin) {
        doc.addPage();
        paintBackground();
        y = topMargin;
      }
      doc.text(line, margin, y);
      y += lineHeight;
    }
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
