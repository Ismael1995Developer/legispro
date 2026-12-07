"use client";

/**
 * Identidade do escritório no navegador: uma busca por sessão de página
 * (cache), hook para os componentes e o download de documento já gerado
 * com a MESMA diagramação da emissão (snapshot) — ou, nos documentos
 * anteriores ao snapshot, com o padrão atual do escritório. O texto gravado
 * do documento nunca é alterado.
 */
import { useEffect, useState } from "react";
import type { DocumentBranding } from "@/lib/documentos/branding";
import {
  identityFields,
  type OfficeIdentity,
  type ResolvedOfficeIdentity,
} from "@/lib/documentos/identidade";
import type { LogoAsset } from "@/lib/documentos/logo-image";
import { loadFormatOptions } from "@/lib/documentos/format-options";
import type { GeneratedDocDTO } from "@/lib/documentos/types";

export interface DocumentIdentityView {
  profile: OfficeIdentity;
  resolved: ResolvedOfficeIdentity;
  branding: DocumentBranding;
  logo: LogoAsset | null;
}

let cached: Promise<DocumentIdentityView> | null = null;

export function fetchDocumentIdentity(): Promise<DocumentIdentityView> {
  if (!cached) {
    cached = fetch("/api/painel/documentos/identidade")
      .then(async (r) => {
        if (!r.ok) {
          const data = await r.json().catch(() => null);
          throw new Error(data?.error ?? "Falha ao carregar a identidade.");
        }
        return r.json() as Promise<DocumentIdentityView>;
      })
      .catch((error) => {
        cached = null; // tenta de novo na próxima
        throw error;
      });
  }
  return cached;
}

/** Depois de salvar nas Configurações: a próxima leitura busca de novo. */
export function primeDocumentIdentity(view: DocumentIdentityView) {
  cached = Promise.resolve(view);
}

export function useDocumentIdentity(): {
  identity: DocumentIdentityView | null;
  error: string | null;
} {
  const [identity, setIdentity] = useState<DocumentIdentityView | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    fetchDocumentIdentity()
      .then((v) => alive && setIdentity(v))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, []);
  return { identity, error };
}

/** Baixa o PDF de um documento já gerado. */
export async function downloadGeneratedDocument(
  doc: Pick<GeneratedDocDTO, "title" | "content" | "layout">,
): Promise<void> {
  const [identity, { downloadDocumentPdf }] = await Promise.all([
    fetchDocumentIdentity(),
    import("@/lib/documentos/pdf"),
  ]);
  const layout = doc.layout;
  downloadDocumentPdf({
    title: doc.title,
    content: doc.content,
    format: layout?.format ?? loadFormatOptions(),
    branding: layout?.branding ?? identity.branding,
    identity: layout?.identity ?? identityFields(identity.resolved),
    logo: identity.logo,
  });
}
