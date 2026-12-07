"use client";

import { useDeferredValue, useMemo } from "react";
import type { DocumentLayout, TextMeasurer } from "@/lib/documentos/layout";
import {
  createPdfMeasurer,
  layoutForPdf,
  type DocumentPdfInput,
} from "@/lib/documentos/pdf";

let measurer: TextMeasurer | null = null;

/**
 * Diagramação para a prévia, com a MESMA métrica do PDF (jsPDF). Adiada
 * (`useDeferredValue`) para a digitação não travar em documento longo.
 */
export function useDocumentLayout(
  input: DocumentPdfInput | null,
): DocumentLayout | null {
  const deferred = useDeferredValue(input);
  return useMemo(() => {
    if (!deferred) return null;
    measurer ??= createPdfMeasurer();
    return layoutForPdf(deferred, measurer);
  }, [deferred]);
}
