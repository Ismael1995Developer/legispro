/**
 * DocumentHeader — timbrado de uma página (logotipo do escritório, nome,
 * advogado(a)/OAB/CNPJ, fio e aviso de minuta). Desenha a região `header`
 * calculada por `layoutDocument`; o PDF desenha a mesma região.
 * Usado dentro do `<svg>` de `DocumentPreview`.
 */
import type { LayoutPage } from "@/lib/documentos/layout";
import LayoutElementSvg from "./LayoutElementSvg";

export default function DocumentHeader({
  page,
  logoUrl,
}: {
  page: LayoutPage;
  logoUrl: string | null;
}) {
  if (page.header.length === 0) return null;
  return (
    <g data-region="header">
      {page.header.map((el, i) => (
        <LayoutElementSvg key={i} element={el} logoUrl={logoUrl} />
      ))}
    </g>
  );
}
