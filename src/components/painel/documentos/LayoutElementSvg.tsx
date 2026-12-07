/**
 * Desenha UM elemento da diagramação (`lib/documentos/layout.ts`) em SVG,
 * nas mesmas coordenadas (pt) que o jsPDF usa no PDF. `textLength` força o
 * texto a ocupar exatamente a largura medida pela métrica do PDF: mesmo que
 * a fonte do navegador seja um pouco diferente, quebra de linha, justificação
 * e quebra de página da prévia são as do PDF.
 */
import type { LayoutElement } from "@/lib/documentos/layout";
import type { PdfFontFamily } from "@/lib/documentos/format-options";

export const SVG_FONT: Record<PdfFontFamily, string> = {
  helvetica: "Helvetica, Arial, 'Liberation Sans', sans-serif",
  times: "'Times New Roman', Times, 'Liberation Serif', serif",
  courier: "'Courier New', Courier, 'Liberation Mono', monospace",
};

const gray = (g: number) => `rgb(${g},${g},${g})`;

export default function LayoutElementSvg({
  element,
  logoUrl,
}: {
  element: LayoutElement;
  logoUrl: string | null;
}) {
  if (element.kind === "image") {
    if (!logoUrl) return null;
    return (
      <image
        href={logoUrl}
        x={element.x}
        y={element.y}
        width={element.width}
        height={element.height}
        opacity={element.opacity}
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
      />
    );
  }
  if (element.kind === "rule") {
    return (
      <line
        x1={element.x1}
        y1={element.y1}
        x2={element.x2}
        y2={element.y2}
        stroke={gray(element.gray)}
        strokeWidth={element.thickness}
      />
    );
  }
  const text = (
    <text
      x={element.x}
      y={element.y}
      fontFamily={SVG_FONT[element.font]}
      fontSize={element.size}
      fontWeight={element.style === "bold" ? 700 : 400}
      fill={
        element.warning
          ? "rgb(185,28,28)"
          : element.pending
            ? "rgb(146,64,14)"
            : gray(element.gray)
      }
      textLength={element.width > 0 ? element.width : undefined}
      lengthAdjust="spacingAndGlyphs"
      xmlSpace="preserve"
    >
      {element.text}
    </text>
  );
  if (!element.pending) return text;
  // Campo pendente: fundo âmbar só na prévia (o PDF não tem destaque).
  return (
    <g>
      <rect
        x={element.x - 1}
        y={element.y - element.size * 0.82}
        width={element.width + 2}
        height={element.size * 1.08}
        rx={1.5}
        fill="rgb(254,243,199)"
      />
      {text}
    </g>
  );
}
