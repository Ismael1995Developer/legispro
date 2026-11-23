import React from "react";
import { clsx } from "clsx";

interface LoadingProps {
  size?: "sm" | "md" | "lg" | "xl";
  text?: string;
  className?: string;
}

export function Loading({ size = "md", text, className }: LoadingProps) {
  const sizeClasses = {
    sm: "h-4 w-4",
    md: "h-8 w-8",
    lg: "h-12 w-12",
    xl: "h-16 w-16",
  };

  return (
    <div
      className={clsx("flex flex-col items-center justify-center", className)}
    >
      <div
        className={clsx(
          "animate-spin rounded-full border-2 border-gray-300 border-t-blue-600",
          sizeClasses[size],
        )}
      />
      {text && <p className="mt-2 text-sm text-gray-600">{text}</p>}
    </div>
  );
}

export function LoadingPage({ text = "Carregando..." }: { text?: string }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <Loading size="xl" text={text} />
    </div>
  );
}

export function LoadingCard({ text = "Carregando..." }: { text?: string }) {
  return (
    <div className="bg-white p-8 rounded-lg shadow">
      <Loading size="lg" text={text} />
    </div>
  );
}

/* ---------- Skeletons (Feature-046.1) ----------
 * Formato da tela enquanto os dados chegam, em vez de "Carregando…": a página
 * não pula quando o conteúdo entra (CLS) e a espera parece menor. Mesmas cores
 * e cantos dos cartões do painel. */

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={clsx("animate-pulse rounded-md bg-gray-200", className)}
    />
  );
}

/** Linhas de tabela no lugar da linha "Carregando…" (mesmo número de colunas). */
export function SkeletonTableRows({
  rows = 6,
  cols,
}: {
  rows?: number;
  cols: number;
}) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} aria-hidden="true">
          {Array.from({ length: cols }, (_, c) => (
            <td key={c} className="px-4 py-3">
              <Skeleton className={clsx("h-4", c === 0 ? "w-40" : "w-20")} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export type SkeletonVariant = "list" | "board" | "agenda" | "cards";

/** Página inteira em carregamento (os `loading.tsx` das rotas do painel). */
export function SkeletonPage({
  variant = "list",
  label = "Carregando",
  header = true,
}: {
  variant?: SkeletonVariant;
  label?: string;
  /** `false` dentro de uma view que já desenha o próprio cabeçalho. */
  header?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
      className="space-y-5"
    >
      <span className="sr-only">{label}…</span>
      {header && (
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-9 w-32 rounded-lg" />
        </div>
      )}
      {variant === "list" && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-20 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-14 rounded-xl" />
          <div className="overflow-hidden rounded-xl border border-gray-200">
            <table className="w-full">
              <tbody className="divide-y divide-gray-100">
                <SkeletonTableRows rows={8} cols={5} />
              </tbody>
            </table>
          </div>
        </>
      )}
      {variant === "board" && (
        <div className="flex gap-4 overflow-hidden">
          {[0, 1, 2, 3].map((col) => (
            <div key={col} className="w-72 shrink-0 space-y-3">
              <Skeleton className="h-6 w-32" />
              {[0, 1, 2].map((card) => (
                <Skeleton key={card} className="h-24 rounded-xl" />
              ))}
            </div>
          ))}
        </div>
      )}
      {variant === "agenda" && (
        <div className="space-y-3">
          <Skeleton className="h-10 rounded-xl" />
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      )}
      {variant === "cards" && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-52 rounded-xl" />
        </>
      )}
    </div>
  );
}
