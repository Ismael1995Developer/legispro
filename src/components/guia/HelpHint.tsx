"use client";

/**
 * Guia Inteligente — ícone de ajuda com balão explicativo.
 *
 *   <HelpHint guide="departamentos.gestores" />
 *   <HelpHint guide="oab.distribuicao">…campo que a orientação explica…</HelpHint>
 *
 * Comportamento (regras em `lib/aprendizado/hint-state.ts`):
 * - abre sozinho UMA vez (primeiro hover do mouse, foco por teclado ou foco em
 *   um campo dentro de `children`), só se as orientações estão ligadas e a
 *   pessoa ainda não deu "Entendi"; depois de fechado, não reabre sozinho;
 * - o ícone abre e fecha a ajuda quando a pessoa quiser (clique, toque, Enter
 *   ou Espaço), inclusive depois do "Entendi" e com as orientações desligadas;
 * - Esc ou clique fora fecham; "Entendi" fecha e não reapresenta.
 *
 * Não bloqueia: não é modal, não prende o foco, não tem fundo escurecido, e o
 * foco só se move quando a PESSOA abre ou fecha pelo ícone/Esc.
 * Aprendizado, não termo legal: consentimentos e termos obrigatórios têm
 * fluxo próprio e nunca usam este componente.
 */

import {
  useCallback,
  useEffect,
  useId,
  useReducer,
  useRef,
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { CircleHelp } from "lucide-react";
import { currentGuides, type GuideDefinition } from "@/lib/aprendizado/guides";
import { INITIAL_HINT, reduceHint } from "@/lib/aprendizado/hint-state";
import { useGuide } from "./GuideProvider";

const BY_KEY = new Map(currentGuides().map((g) => [g.key, g]));

/** Versão mais recente da orientação, ou `undefined` se a chave não existe. */
export function latestGuide(key: string): GuideDefinition | undefined {
  return BY_KEY.get(key);
}

/** Foco que veio do teclado (ou de um campo), não de um clique no ícone. */
function isKeyboardFocus(target: EventTarget | null): boolean {
  try {
    return (target as HTMLElement).matches(":focus-visible");
  } catch {
    return true;
  }
}

export default function HelpHint({
  guide: key,
  children,
  placement = "start",
  className = "",
}: {
  /** Chave da orientação (`lib/aprendizado/guides.ts`). */
  guide: string;
  /** Opcional: a área que a orientação explica (hover/foco nela também abre). */
  children?: ReactNode;
  /** `end` alinha o balão à direita do ícone (perto da borda direita). */
  placement?: "start" | "end";
  className?: string;
}) {
  const guide = latestGuide(key);
  const ctx = useGuide();
  const [state, dispatch] = useReducer(reduceHint, INITIAL_HINT);
  const rootRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const titleId = useId();

  const understood = guide ? ctx.isUnderstood(guide) : false;

  const engage = useCallback(() => {
    if (!guide || !ctx.ready || state.open) return;
    // Já abriu sozinho nesta sessão (mesmo em outra tela): não repete.
    if (ctx.wasAutoShown(guide)) return;
    // Orientações desligadas ou já entendida: só a ajuda manual (ícone).
    if (!ctx.enabled || understood) return;
    ctx.markAutoShown(guide);
    dispatch({ type: "engage", enabled: ctx.enabled, understood });
  }, [guide, ctx, state.open, understood]);

  // Esc e clique fora fecham (sem prender o foco em lugar nenhum).
  useEffect(() => {
    if (!state.open) return;
    const onPointerDown = (event: globalThis.PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        dispatch({ type: "close" });
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [state.open]);

  if (!guide) return null;

  const close = (returnFocus: boolean) => {
    dispatch({ type: "close" });
    if (returnFocus) buttonRef.current?.focus();
  };

  return (
    <span
      ref={rootRef}
      className={`relative inline-flex items-center gap-1.5 ${className}`}
      onPointerEnter={(event: PointerEvent) => {
        // Toque emula "mouseenter" antes do clique: só o mouse conta como hover.
        if (event.pointerType === "mouse") engage();
      }}
      onFocusCapture={(event: FocusEvent) => {
        // Clique/toque no próprio ícone foca o botão sem ser "teclado": quem
        // abre é o clique, não o foco (senão abriria e fecharia no mesmo toque).
        if (
          event.target === buttonRef.current &&
          !isKeyboardFocus(event.target)
        )
          return;
        engage();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && state.open) {
          event.stopPropagation();
          close(true);
        }
      }}
    >
      {children}
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Ajuda: ${guide.title}`}
        aria-expanded={state.open}
        aria-controls={state.open ? panelId : undefined}
        aria-haspopup="dialog"
        onClick={() => {
          if (!state.open) ctx.markAutoShown(guide);
          dispatch({ type: "toggle" });
        }}
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-primary hover:bg-gray-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [@media(pointer:coarse)]:-m-2"
      >
        <CircleHelp aria-hidden="true" className="h-4 w-4" />
      </button>
      {state.open ? (
        <div
          id={panelId}
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          className={`absolute top-full z-20 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-gray-200 bg-white p-4 text-left text-sm text-gray-700 shadow-lg ${placement === "end" ? "right-0" : "left-0"}`}
        >
          <p id={titleId} className="mb-2 font-semibold text-gray-900">
            {guide.title}
          </p>
          <div className="space-y-2">
            {guide.body.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                if (!understood) ctx.markUnderstood(guide);
                dispatch({ type: "understood" });
                buttonRef.current?.focus();
              }}
              className="inline-flex items-center justify-center rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-white hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {understood ? "Fechar" : "Entendi"}
            </button>
            <Link
              href="/painel/configuracoes/aprendizado"
              className="text-xs font-medium text-primary underline-offset-2 hover:underline"
            >
              Gerenciar orientações
            </Link>
          </div>
        </div>
      ) : null}
    </span>
  );
}
