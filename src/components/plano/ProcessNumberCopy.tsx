"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/**
 * Número do processo com botão de copiar. Copia o número como está na tela
 * (CNJ com pontuação), com retorno visível e para leitor de tela.
 */
export default function ProcessNumberCopy({
  number,
  className = "",
  iconOnly = false,
}: {
  number: string;
  className?: string;
  /** Só o botão de copiar, para quando o número já aparece ao lado (link, título). */
  iconOnly?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(number);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      {iconOnly ? null : (
        <span className="break-all font-mono tabular-nums">{number}</span>
      )}
      <button
        type="button"
        onClick={copy}
        aria-label={`Copiar número do processo ${number}`}
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-gray-200 text-gray-700 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? "Número copiado" : ""}
      </span>
    </span>
  );
}
