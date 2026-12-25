"use client";

import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

export type PasswordInputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "type"
> & {
  /** Classe do contêiner `relative` que envolve o campo e o botão. */
  wrapperClassName?: string;
  /** Classe do botão do olho, quando a cor padrão não servir à tela. */
  toggleClassName?: string;
  /**
   * Ícone decorativo à esquerda (já posicionado com `absolute`). Fica dentro
   * do mesmo contêiner do campo; fora dele, o campo o cobriria.
   */
  leadingIcon?: React.ReactNode;
};

/** Estado do botão para cada momento: o campo e o nome acessível andam juntos. */
export function passwordToggleState(visible: boolean) {
  return {
    type: visible ? "text" : "password",
    label: visible ? "Ocultar senha" : "Mostrar senha",
    pressed: visible,
  } as const;
}

/**
 * Campo de senha com o botão de mostrar/ocultar.
 *
 * - Sempre começa oculto (`type="password"`).
 * - O botão é `type="button"`: nunca envia o formulário.
 * - O valor fica no mesmo `<input>`; só o `type` muda, então o autofill e o
 *   `autoComplete` continuam valendo.
 * - A tela passa a classe do campo dela em `className`; o `pr-11` vem por
 *   cima, para o texto não encostar no ícone. O `block` tira a folga da linha
 *   de base, para o botão ter a altura exata do campo.
 */
export function PasswordInput({
  className,
  wrapperClassName,
  toggleClassName,
  leadingIcon,
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const state = passwordToggleState(visible);

  return (
    <div className={cn("relative", wrapperClassName)}>
      {leadingIcon}
      <input
        {...props}
        type={state.type}
        className={cn("block", className, "pr-11")}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={state.label}
        aria-pressed={state.pressed}
        aria-controls={props.id}
        className={cn(
          // Alvo de toque de 44 × 44 px, centrado na altura do campo (que
          // varia de tela para tela).
          "absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-r-lg text-gray-500 transition-colors hover:text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-secondary-dark",
          toggleClassName,
        )}
      >
        {visible ? (
          <EyeOff className="h-5 w-5" aria-hidden="true" />
        ) : (
          <Eye className="h-5 w-5" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
