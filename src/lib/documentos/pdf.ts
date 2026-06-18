/**
 * Geração de PDF no navegador (jsPDF) a partir do conteúdo de texto já
 * resolvido. Layout A4 com margens, cabeçalho do escritório, título e corpo
 * paginado. Usado pelos componentes do painel (client-side).
 */

import { jsPDF } from "jspdf";
import { OFFICE } from "./office";

/** Remove acentos não suportados? jsPDF core fonts (Helvetica) suportam Latin-1,
 * então mantemos o texto como está. */
function sanitize(text: string): string {
  return text.replace(/\r\n/g, "\n").replace(/\t/g, "    ");
}

/** Gera o PDF e dispara o download. Retorna o nome do arquivo. */
export function downloadDocumentPdf(title: string, content: string): string {
  const doc = new jsPDF({ unit: "pt", format: "a4" });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 56; // ~2cm
  const maxWidth = pageWidth - margin * 2;
  const lineHeight = 16;
  let y = margin;

  // Cabeçalho do escritório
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
      if (y > pageHeight - margin) {
        doc.addPage();
        y = margin;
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
