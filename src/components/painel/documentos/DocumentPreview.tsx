"use client";

/**
 * DocumentPreview — prévia fiel do PDF: as páginas A4 que `layoutDocument`
 * calculou (as mesmas que o jsPDF desenha), em SVG. Campo pendente aparece
 * destacado em âmbar; o resto é exatamente o que vai para o papel.
 *
 * Recebe a diagramação pronta (ver `useDocumentLayout`) para que a mesma
 * conta sirva à prévia e ao download.
 */
import type { DocumentLayout } from "@/lib/documentos/layout";
import DocumentFooter from "./DocumentFooter";
import DocumentHeader from "./DocumentHeader";
import LayoutElementSvg from "./LayoutElementSvg";

export default function DocumentPreview({
  layout,
  logoUrl,
  maxPages,
  className = "",
  label = "Pré-visualização do documento",
}: {
  layout: DocumentLayout;
  logoUrl: string | null;
  /** Mostra só as primeiras páginas (ex.: prévia da configuração). */
  maxPages?: number;
  className?: string;
  label?: string;
}) {
  const pages = maxPages ? layout.pages.slice(0, maxPages) : layout.pages;
  const total = layout.pages.length;
  return (
    <section aria-label={label} className={`space-y-4 ${className}`}>
      {pages.map((page) => (
        <figure key={page.number} className="m-0">
          <svg
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            className="block h-auto w-full rounded-sm bg-white shadow-md ring-1 ring-gray-200"
            role="img"
            aria-label={`Página ${page.number} de ${total}`}
          >
            <g data-region="watermark">
              {page.watermark.map((el, i) => (
                <LayoutElementSvg key={i} element={el} logoUrl={logoUrl} />
              ))}
            </g>
            <DocumentHeader page={page} logoUrl={logoUrl} />
            <g data-region="content">
              {page.content.map((el, i) => (
                <LayoutElementSvg key={i} element={el} logoUrl={logoUrl} />
              ))}
            </g>
            <DocumentFooter page={page} />
          </svg>
          <figcaption className="mt-1 text-center text-xs text-gray-500">
            Página {page.number} de {total}
          </figcaption>
        </figure>
      ))}
      {maxPages && total > maxPages && (
        <p className="text-center text-xs text-gray-500">
          + {total - maxPages} página(s)
        </p>
      )}
    </section>
  );
}
