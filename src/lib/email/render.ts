/**
 * Renderização de template React → HTML + texto puro (OSS-A4). Camada
 * separada de template (`templates/`) e de envio (`send-template.ts`) —
 * esta função não sabe nada de SMTP nem decide para quem/quando enviar.
 */
import type { ReactElement } from "react";
import { render, toPlainText } from "@react-email/render";

export interface RenderedEmail {
  html: string;
  text: string;
}

/** Renderiza um template (`.tsx` de `templates/`) para HTML + fallback texto puro. */
export async function renderEmailTemplate(
  element: ReactElement,
): Promise<RenderedEmail> {
  const html = await render(element);
  const text = toPlainText(html);
  return { html, text };
}
