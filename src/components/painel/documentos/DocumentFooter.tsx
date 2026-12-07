/**
 * DocumentFooter — rodapé de uma página (endereço, telefone e e-mail do
 * escritório; "Página n de N" quando há mais de uma). Desenha a região
 * `footer` calculada por `layoutDocument`; o PDF desenha a mesma região.
 * Usado dentro do `<svg>` de `DocumentPreview`.
 */
import type { LayoutPage } from "@/lib/documentos/layout";
import LayoutElementSvg from "./LayoutElementSvg";

export default function DocumentFooter({ page }: { page: LayoutPage }) {
  if (page.footer.length === 0) return null;
  return (
    <g data-region="footer">
      {page.footer.map((el, i) => (
        <LayoutElementSvg key={i} element={el} logoUrl={null} />
      ))}
    </g>
  );
}
