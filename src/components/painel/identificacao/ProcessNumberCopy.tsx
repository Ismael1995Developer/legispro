"use client";

/**
 * Número CNJ formatado com botão de copiar. Único jeito de mostrar um CNJ no
 * painel quando ele deve poder ser copiado (ver identificacao/README.md).
 *
 * - Um clique copia o número formatado; o ícone vira check e aparece "Copiado"
 *   por 2 s. Se a área de transferência recusar, aparece "Não foi possível
 *   copiar" (o número continua selecionável na tela).
 * - O clique não sobe para o card nem segue o link em volta.
 * - Teclado (Tab, Enter, Espaço), leitor de tela (aria-label e aviso por
 *   `role="status"`) e área de toque de 44 px no celular (botão de 32 px com área clicável ampliada).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { formatCnj } from "@/lib/processos/cnj";
import { copyText } from "@/lib/ui/clipboard";
import { cn } from "@/lib/utils";

type CopyState = "idle" | "copied" | "failed";

export const COPY_FEEDBACK_MS = 2000;

export interface ProcessNumberCopyProps {
  /** CNJ com ou sem máscara. Vazio: nada é exibido. */
  number: string | null | undefined;
  className?: string;
  /** Classe do texto do número (fonte, cor, tamanho). */
  numberClassName?: string;
  /** Esconde o número e deixa só o botão (quando o número já está na tela). */
  iconOnly?: boolean;
}

export function ProcessNumberCopy({
  number,
  className,
  numberClassName,
  iconOnly = false,
}: ProcessNumberCopyProps) {
  const [state, setState] = useState<CopyState>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const formatted = formatCnj(number?.trim());

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const copy = useCallback(
    async (event: React.SyntheticEvent) => {
      // Dentro de card clicável ou de link: copiar não abre nada.
      event.preventDefault();
      event.stopPropagation();
      const ok = await copyText(formatted);
      setState(ok ? "copied" : "failed");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setState("idle"), COPY_FEEDBACK_MS);
    },
    [formatted],
  );

  if (!formatted) return null;

  const Icon = state === "copied" ? Check : Copy;
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1", className)}>
      {!iconOnly && (
        <span className={cn("min-w-0 break-all tabular-nums", numberClassName)}>
          {formatted}
        </span>
      )}
      <button
        type="button"
        onClick={copy}
        // Não deixa o card tratar o toque/tecla como abertura.
        onKeyDown={(event) => event.stopPropagation()}
        onKeyUp={(event) => event.stopPropagation()}
        // Dentro de card arrastável (dnd-kit), tocar aqui não inicia arraste.
        onPointerDown={(event) => event.stopPropagation()}
        onMouseDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
        aria-label={`Copiar número do processo ${formatted}`}
        title="Copiar número do processo"
        className={cn(
          // Ícone e botão visual de 32 px; o ::before amplia a área clicável
          // para 44 px (toque) sem aumentar o ícone nem a altura da linha.
          "relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-gray-400 transition-colors",
          "before:absolute before:-inset-[6px] before:content-['']",
          "hover:bg-gray-100 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
          state === "copied" && "text-emerald-600",
          state === "failed" && "text-red-600",
        )}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {/* Sempre no DOM: leitores de tela só anunciam região que já existe. */}
      <span
        role="status"
        aria-live="polite"
        className={cn(
          "text-xs font-medium",
          state === "idle" && "sr-only",
          state === "copied" && "text-emerald-700",
          state === "failed" && "text-red-700",
        )}
      >
        {state === "copied" && "Copiado"}
        {state === "failed" && "Não foi possível copiar"}
      </span>
    </span>
  );
}
